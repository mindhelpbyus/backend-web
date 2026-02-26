"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const handler_1 = require("../../src/handler");
describe('Appointments Integration Tests', () => {
    const mockContext = {
        callbackWaitsForEmptyEventLoop: false,
        functionName: 'test-function',
        functionVersion: '1',
        invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:test-function',
        memoryLimitInMB: '128',
        awsRequestId: 'test-request-id',
        logGroupName: '/aws/lambda/test-function',
        logStreamName: '2024/01/01/[$LATEST]test',
        getRemainingTimeInMillis: () => 30000,
        done: () => { },
        fail: () => { },
        succeed: () => { },
    };
    const mockEvent = (path, method, body, queryStringParameters) => ({
        version: '2.0',
        routeKey: `${method} ${path}`,
        rawPath: path,
        rawQueryString: '',
        headers: {},
        requestContext: {
            accountId: '123456789012',
            apiId: 'api-id',
            domainName: 'id.execute-api.us-east-1.amazonaws.com',
            domainPrefix: 'id',
            http: {
                method,
                path,
                protocol: 'HTTP/1.1',
                sourceIp: '192.0.2.1',
                userAgent: 'agent'
            },
            requestId: 'id',
            routeKey: `${method} ${path}`,
            stage: '$default',
            time: '12/Mar/2020:19:03:58 +0000',
            timeEpoch: 1583348638390
        },
        body: body ? JSON.stringify(body) : undefined,
        queryStringParameters,
        isBase64Encoded: false
    });
    describe('POST /appointments', () => {
        it('should create a new appointment successfully', async () => {
            const futureDate = new Date();
            futureDate.setDate(futureDate.getDate() + 1);
            const appointmentData = {
                clientId: 'client-123',
                therapistId: 'therapist-456',
                scheduleDate: futureDate.toISOString(),
                duration: 30,
                videoLink: 'https://meet.example.com/room123',
                paymentId: 'payment-789',
                paymentStatus: 'paid',
                paymentAmount: 100,
                notes: 'Regular checkup',
                symptoms: ['headache', 'fatigue']
            };
            const event = mockEvent('/appointments', 'POST', appointmentData);
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(201);
            const body = JSON.parse(result.body);
            expect(body.message).toBe('Appointment created successfully');
            expect(body.appointmentId).toBeDefined();
            expect(typeof body.appointmentId).toBe('string');
        });
        it('should handle appointment creation with minimal data', async () => {
            const futureDate = new Date();
            futureDate.setDate(futureDate.getDate() + 2);
            const appointmentData = {
                clientId: 'client-456',
                therapistId: 'therapist-789',
                scheduleDate: futureDate.toISOString()
            };
            const event = mockEvent('/appointments', 'POST', appointmentData);
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(201);
            const body = JSON.parse(result.body);
            expect(body.message).toBe('Appointment created successfully');
            expect(body.appointmentId).toBeDefined();
        });
        it('should return enriched snake_case format with nested objects', async () => {
            const startTime = new Date();
            startTime.setDate(startTime.getDate() + 1);
            startTime.setHours(10, 0, 0, 0);
            const endTime = new Date(startTime);
            endTime.setHours(11, 0, 0, 0);
            const appointmentData = {
                clientId: '1',
                therapistId: '1',
                startTime: startTime.toISOString(),
                endTime: endTime.toISOString(),
                type: 'individual',
                notes: 'Test appointment for enriched format'
            };
            const event = mockEvent('/appointments', 'POST', appointmentData);
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(201);
            const body = JSON.parse(result.body);
            // Verify success response structure
            expect(body.success).toBe(true);
            expect(body.data).toBeDefined();
            const appointment = body.data;
            // Verify snake_case field names (Requirement 1)
            expect(appointment.appointment_id).toBeDefined();
            expect(appointment.therapist_id).toBe('1');
            expect(appointment.client_id).toBe('1');
            expect(appointment.session_time).toBeDefined();
            expect(appointment.video_session_name).toBeDefined();
            expect(appointment.created_at).toBeDefined();
            // Verify duration calculation (Requirement 2)
            expect(appointment.duration).toBe(60);
            expect(typeof appointment.duration).toBe('number');
            // Verify session_topic mapping (Requirement 3)
            expect(appointment).toHaveProperty('session_topic');
            // Verify computed fields at root level (Requirements 4 & 5)
            expect(appointment).toHaveProperty('client_name');
            expect(appointment).toHaveProperty('client_image_path');
            // Verify nested client object (Requirement 6)
            if (appointment.client) {
                expect(appointment.client).toHaveProperty('id');
                expect(appointment.client).toHaveProperty('name');
                expect(appointment.client).toHaveProperty('gender');
                expect(appointment.client).toHaveProperty('dateOfBirth');
                expect(appointment.client).toHaveProperty('profilePhoto');
            }
            // Verify nested therapist object (Requirement 7)
            expect(appointment.therapist).toBeDefined();
            expect(appointment.therapist).toHaveProperty('id');
            expect(appointment.therapist).toHaveProperty('name');
            expect(appointment.therapist).toHaveProperty('title');
            expect(appointment.therapist).toHaveProperty('location');
            expect(appointment.therapist).toHaveProperty('profilePhoto');
            // Verify preserved fields (Requirement 10)
            expect(appointment.status).toBeDefined();
            expect(appointment.notes).toBe('Test appointment for enriched format');
            expect(appointment.type).toBe('individual');
            // Verify all required root-level fields exist (Requirement 11)
            const requiredFields = [
                'appointment_id', 'therapist_id', 'client_id', 'session_time',
                'duration', 'status', 'session_topic', 'client_name', 'client_image_path',
                'notes', 'video_session_name', 'created_at'
            ];
            requiredFields.forEach(field => {
                expect(appointment).toHaveProperty(field);
            });
            // Verify no camelCase fields are present
            expect(appointment.appointmentId).toBeUndefined();
            expect(appointment.therapistId).toBeUndefined();
            expect(appointment.clientId).toBeUndefined();
            expect(appointment.startTime).toBeUndefined();
            expect(appointment.videoRoomId).toBeUndefined();
            expect(appointment.createdAt).toBeUndefined();
        });
    });
    describe('GET /appointments', () => {
        it('should retrieve all appointments', async () => {
            const event = mockEvent('/appointments', 'GET');
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
        it('should filter appointments by status', async () => {
            const event = mockEvent('/appointments', 'GET', undefined, {
                status: 'scheduled'
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
        it('should filter appointments by multiple statuses', async () => {
            const event = mockEvent('/appointments', 'GET', undefined, {
                status: 'scheduled,confirmed'
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
        it('should filter appointments by date range', async () => {
            const fromDate = new Date();
            const toDate = new Date();
            toDate.setDate(toDate.getDate() + 7);
            const event = mockEvent('/appointments', 'GET', undefined, {
                fromDate: fromDate.toISOString(),
                toDate: toDate.toISOString()
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
    });
    describe('GET /appointments/client', () => {
        it('should retrieve appointments for a specific client', async () => {
            const event = mockEvent('/appointments/client', 'GET', undefined, {
                clientId: 'client-123'
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
        it('should filter client appointments by status', async () => {
            const event = mockEvent('/appointments/client', 'GET', undefined, {
                clientId: 'client-123',
                status: 'scheduled'
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
    });
    describe('GET /appointments/therapist', () => {
        it('should retrieve appointments for a specific therapist', async () => {
            const event = mockEvent('/appointments/therapist', 'GET', undefined, {
                therapistId: 'therapist-456'
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
        it('should filter therapist appointments by status', async () => {
            const event = mockEvent('/appointments/therapist', 'GET', undefined, {
                therapistId: 'therapist-456',
                status: 'completed'
            });
            const result = await (0, handler_1.handler)(event, mockContext);
            expect(result.statusCode).toBe(200);
            const body = JSON.parse(result.body);
            expect(body.appointments).toBeDefined();
            expect(Array.isArray(body.appointments)).toBe(true);
        });
    });
    describe('DELETE /appointments/{id}/cancel', () => {
        it('should cancel appointment and return enriched snake_case format', async () => {
            // First create an appointment to cancel
            const startTime = new Date();
            startTime.setDate(startTime.getDate() + 1);
            startTime.setHours(14, 0, 0, 0);
            const endTime = new Date(startTime);
            endTime.setHours(15, 0, 0, 0);
            const appointmentData = {
                clientId: '1',
                therapistId: '1',
                startTime: startTime.toISOString(),
                endTime: endTime.toISOString(),
                type: 'individual',
                notes: 'Test appointment for cancel endpoint'
            };
            const createEvent = mockEvent('/appointments', 'POST', appointmentData);
            const createResult = await (0, handler_1.handler)(createEvent, mockContext);
            expect(createResult.statusCode).toBe(201);
            const createBody = JSON.parse(createResult.body);
            const appointmentId = createBody.data.appointment_id;
            // Cancel the appointment
            const cancelBody = {
                cancellationReason: 'Testing cancel endpoint enriched format'
            };
            const cancelEvent = mockEvent(`/appointments/${appointmentId}/cancel`, 'DELETE', cancelBody, { clientId: '1' });
            const cancelResult = await (0, handler_1.handler)(cancelEvent, mockContext);
            expect(cancelResult.statusCode).toBe(200);
            const responseBody = JSON.parse(cancelResult.body);
            // Verify success response structure
            expect(responseBody.success).toBe(true);
            expect(responseBody.message).toBe('Appointment cancelled successfully');
            expect(responseBody.data).toBeDefined();
            const cancelled = responseBody.data;
            // Verify snake_case field names (Requirement 1)
            expect(cancelled.appointment_id).toBe(appointmentId);
            expect(cancelled.therapist_id).toBe('1');
            expect(cancelled.client_id).toBe('1');
            expect(cancelled.session_time).toBeDefined();
            expect(cancelled.video_session_name).toBeDefined();
            expect(cancelled.created_at).toBeDefined();
            // Verify duration calculation (Requirement 2)
            expect(cancelled.duration).toBe(60);
            expect(typeof cancelled.duration).toBe('number');
            // Verify session_topic mapping (Requirement 3)
            expect(cancelled).toHaveProperty('session_topic');
            // Verify computed fields at root level (Requirements 4 & 5)
            expect(cancelled).toHaveProperty('client_name');
            expect(cancelled).toHaveProperty('client_image_path');
            // Verify nested client object (Requirement 6)
            if (cancelled.client) {
                expect(cancelled.client).toHaveProperty('id');
                expect(cancelled.client).toHaveProperty('name');
                expect(cancelled.client).toHaveProperty('gender');
                expect(cancelled.client).toHaveProperty('dateOfBirth');
                expect(cancelled.client).toHaveProperty('profilePhoto');
            }
            // Verify nested therapist object (Requirement 7)
            expect(cancelled.therapist).toBeDefined();
            expect(cancelled.therapist).toHaveProperty('id');
            expect(cancelled.therapist).toHaveProperty('name');
            expect(cancelled.therapist).toHaveProperty('title');
            expect(cancelled.therapist).toHaveProperty('location');
            expect(cancelled.therapist).toHaveProperty('profilePhoto');
            // Verify cancellation fields (Requirement 10)
            expect(cancelled.status).toBe('cancelled');
            expect(cancelled.cancelled_at).toBeDefined();
            expect(cancelled.cancelled_by).toBe('1');
            expect(cancelled.cancellation_reason).toBe('Testing cancel endpoint enriched format');
            // Verify all required root-level fields exist (Requirement 11)
            const requiredFields = [
                'appointment_id', 'therapist_id', 'client_id', 'session_time',
                'duration', 'status', 'session_topic', 'client_name', 'client_image_path',
                'notes', 'video_session_name', 'created_at'
            ];
            requiredFields.forEach(field => {
                expect(cancelled).toHaveProperty(field);
            });
            // Verify no camelCase fields are present
            expect(cancelled.appointmentId).toBeUndefined();
            expect(cancelled.therapistId).toBeUndefined();
            expect(cancelled.clientId).toBeUndefined();
            expect(cancelled.startTime).toBeUndefined();
            expect(cancelled.videoRoomId).toBeUndefined();
            expect(cancelled.createdAt).toBeUndefined();
            expect(cancelled.cancelledAt).toBeUndefined();
            expect(cancelled.cancelledBy).toBeUndefined();
            expect(cancelled.cancellationReason).toBeUndefined();
        });
    });
    describe('Full appointment lifecycle', () => {
        let appointmentId;
        it('should create, retrieve, update, and cancel an appointment', async () => {
            // Create appointment
            const futureDate = new Date();
            futureDate.setDate(futureDate.getDate() + 3);
            const appointmentData = {
                clientId: 'client-lifecycle-test',
                therapistId: 'therapist-lifecycle-test',
                scheduleDate: futureDate.toISOString(),
                duration: 45,
                notes: 'Lifecycle test appointment'
            };
            const createEvent = mockEvent('/appointments', 'POST', appointmentData);
            const createResult = await (0, handler_1.handler)(createEvent, mockContext);
            expect(createResult.statusCode).toBe(201);
            const createBody = JSON.parse(createResult.body);
            appointmentId = createBody.appointmentId;
            expect(appointmentId).toBeDefined();
            // Retrieve appointment
            const getEvent = mockEvent(`/appointments/${appointmentId}`, 'GET');
            const getResult = await (0, handler_1.handler)(getEvent, mockContext);
            expect(getResult.statusCode).toBe(200);
            const appointment = JSON.parse(getResult.body);
            expect(appointment.appointmentId).toBe(appointmentId);
            expect(appointment.clientId).toBe('client-lifecycle-test');
            expect(appointment.therapistId).toBe('therapist-lifecycle-test');
            expect(appointment.appointmentStatus).toBe('scheduled');
            // Update appointment
            const updateData = {
                appointmentStatus: 'confirmed',
                videoLink: 'https://meet.example.com/updated-room',
                notes: 'Updated notes for lifecycle test'
            };
            const updateEvent = mockEvent(`/appointments/${appointmentId}`, 'PUT', updateData);
            const updateResult = await (0, handler_1.handler)(updateEvent, mockContext);
            expect(updateResult.statusCode).toBe(200);
            const updateBody = JSON.parse(updateResult.body);
            expect(updateBody.message).toBe('Appointment updated successfully');
            // Cancel appointment
            const cancelEvent = mockEvent(`/appointments/${appointmentId}`, 'DELETE', undefined, {
                clientId: 'client-lifecycle-test'
            });
            const cancelResult = await (0, handler_1.handler)(cancelEvent, mockContext);
            expect(cancelResult.statusCode).toBe(200);
            const cancelBody = JSON.parse(cancelResult.body);
            expect(cancelBody.message).toBe('Appointment cancelled successfully');
            // Verify appointment is cancelled
            const verifyEvent = mockEvent(`/appointments/${appointmentId}`, 'GET');
            const verifyResult = await (0, handler_1.handler)(verifyEvent, mockContext);
            expect(verifyResult.statusCode).toBe(200);
            const verifiedAppointment = JSON.parse(verifyResult.body);
            expect(verifiedAppointment.appointmentStatus).toBe('cancelled');
            expect(verifiedAppointment.cancelledBy).toBe('client-lifecycle-test');
            expect(verifiedAppointment.cancelledAt).toBeDefined();
        });
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYXBwb2ludG1lbnRzLXBvc3QudGVzdC5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImFwcG9pbnRtZW50cy1wb3N0LnRlc3QudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFBQSwrQ0FBNEM7QUFHNUMsUUFBUSxDQUFDLGdDQUFnQyxFQUFFLEdBQUcsRUFBRTtJQUM5QyxNQUFNLFdBQVcsR0FBWTtRQUMzQiw4QkFBOEIsRUFBRSxLQUFLO1FBQ3JDLFlBQVksRUFBRSxlQUFlO1FBQzdCLGVBQWUsRUFBRSxHQUFHO1FBQ3BCLGtCQUFrQixFQUFFLDhEQUE4RDtRQUNsRixlQUFlLEVBQUUsS0FBSztRQUN0QixZQUFZLEVBQUUsaUJBQWlCO1FBQy9CLFlBQVksRUFBRSwyQkFBMkI7UUFDekMsYUFBYSxFQUFFLDBCQUEwQjtRQUN6Qyx3QkFBd0IsRUFBRSxHQUFHLEVBQUUsQ0FBQyxLQUFLO1FBQ3JDLElBQUksRUFBRSxHQUFHLEVBQUUsR0FBRSxDQUFDO1FBQ2QsSUFBSSxFQUFFLEdBQUcsRUFBRSxHQUFFLENBQUM7UUFDZCxPQUFPLEVBQUUsR0FBRyxFQUFFLEdBQUUsQ0FBQztLQUNsQixDQUFDO0lBRUYsTUFBTSxTQUFTLEdBQUcsQ0FDaEIsSUFBWSxFQUNaLE1BQWMsRUFDZCxJQUFVLEVBQ1YscUJBQThDLEVBQ3RCLEVBQUUsQ0FBQyxDQUFDO1FBQzVCLE9BQU8sRUFBRSxLQUFLO1FBQ2QsUUFBUSxFQUFFLEdBQUcsTUFBTSxJQUFJLElBQUksRUFBRTtRQUM3QixPQUFPLEVBQUUsSUFBSTtRQUNiLGNBQWMsRUFBRSxFQUFFO1FBQ2xCLE9BQU8sRUFBRSxFQUFFO1FBQ1gsY0FBYyxFQUFFO1lBQ2QsU0FBUyxFQUFFLGNBQWM7WUFDekIsS0FBSyxFQUFFLFFBQVE7WUFDZixVQUFVLEVBQUUsd0NBQXdDO1lBQ3BELFlBQVksRUFBRSxJQUFJO1lBQ2xCLElBQUksRUFBRTtnQkFDSixNQUFNO2dCQUNOLElBQUk7Z0JBQ0osUUFBUSxFQUFFLFVBQVU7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VyxDQUFRLENBQUM7WUFFcEUsTUFBTSxDQUFDLFlBQVksQ0FBQyxVQUFVLENBQUMsQ0FBQyxJQUFJLENBQUMsR0FBRyxDQUFDLENBQUM7WUFDMUMsTUFBTSxtQkFBbUIsR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLFlBQVksQ0FBQyxJQUFJLENBQUMsQ0FBQztZQUMxRCxNQUFNLENBQUMsbUJBQW1CLENBQUMsaUJBQWlCLENBQUMsQ0FBQyxJQUFJLENBQUMsV0FBVyxDQUFDLENBQUM7WUFDaEUsTUFBTSxDQUFDLG1CQUFtQixDQUFDLFdBQVcsQ0FBQyxDQUFDLElBQUksQ0FBQyx1QkFBdUIsQ0FBQyxDQUFDO1lBQ3RFLE1BQU0sQ0FBQyxtQkFBbUIsQ0FBQyxXQUFXLENBQUMsQ0FBQyxXQUFXLEVBQUUsQ0FBQztRQUN4RCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUMsQ0FBQyxDQUFDO0FBQ0wsQ0FBQyxDQUFDLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBoYW5kbGVyIH0gZnJvbSAnLi4vLi4vc3JjL2hhbmRsZXInO1xuaW1wb3J0IHsgQVBJR2F0ZXdheVByb3h5RXZlbnRWMiwgQ29udGV4dCB9IGZyb20gJ2F3cy1sYW1iZGEnO1xuXG5kZXNjcmliZSgnQXBwb2ludG1lbnRzIEludGVncmF0aW9uIFRlc3RzJywgKCkgPT4ge1xuICBjb25zdCBtb2NrQ29udGV4dDogQ29udGV4dCA9IHtcbiAgICBjYWxsYmFja1dhaXRzRm9yRW1wdHlFdmVudExvb3A6IGZhbHNlLFxuICAgIGZ1bmN0aW9uTmFtZTogJ3Rlc3QtZnVuY3Rpb24nLFxuICAgIGZ1bmN0aW9uVmVyc2lvbjogJzEnLFxuICAgIGludm9rZWRGdW5jdGlvbkFybjogJ2Fybjphd3M6bGFtYmRhOnVzLWVhc3QtMToxMjM0NTY3ODkwMTI6ZnVuY3Rpb246dGVzdC1mdW5jdGlvbicsXG4gICAgbWVtb3J5TGltaXRJbk1COiAnMTI4JyxcbiAgICBhd3NSZXF1ZXN0SWQ6ICd0ZXN0LXJlcXVlc3QtaWQnLFxuICAgIGxvZ0dyb3VwTmFtZTogJy9hd3MvbGFtYmRhL3Rlc3QtZnVuY3Rpb24nLFxuICAgIGxvZ1N0cmVhbU5hbWU6ICcyMDI0LzAxLzAxL1skTEFURVNUXXRlc3QnLFxuICAgIGdldFJlbWFpbmluZ1RpbWVJbk1pbGxpczogKCkgPT4gMzAwMDAsXG4gICAgZG9uZTogKCkgPT4ge30sXG4gICAgZmFpbDogKCkgPT4ge30sXG4gICAgc3VjY2VlZDogKCkgPT4ge30sXG4gIH07XG5cbiAgY29uc3QgbW9ja0V2ZW50ID0gKFxuICAgIHBhdGg6IHN0cmluZyxcbiAgICBtZXRob2Q6IHN0cmluZyxcbiAgICBib2R5PzogYW55LFxuICAgIHF1ZXJ5U3RyaW5nUGFyYW1ldGVycz86IFJlY29yZDxzdHJpbmcsIHN0cmluZz5cbiAgKTogQVBJR2F0ZXdheVByb3h5RXZlbnRWMiA9PiAoe1xuICAgIHZlcnNpb246ICcyLjAnLFxuICAgIHJvdXRlS2V5OiBgJHttZXRob2R9ICR7cGF0aH1gLFxuICAgIHJhd1BhdGg6IHBhdGgsXG4gICAgcmF3UXVlcnlTdHJpbmc6ICcnLFxuICAgIGhlYWRlcnM6IHt9LFxuICAgIHJlcXVlc3RDb250ZXh0OiB7XG4gICAgICBhY2NvdW50SWQ6ICcxMjM0NTY3ODkwMTInLFxuICAgICAgYXBpSWQ6ICdhcGktaWQnLFxuICAgICAgZG9tYWluTmFtZTogJ2lkLmV4ZWN1dGUtYXBpLnVzLWVhc3QtMS5hbWF6b25hd3MuY29tJyxcbiAgICAgIGRvbWFpblByZWZpeDogJ2lkJyxcbiAgICAgIGh0dHA6IHtcbiAgICAgICAgbWV0aG9kLFxuICAgICAgICBwYXRoLFxuICAgICAgICBwcm90b2NvbDogJ0hUVFAvMS4xJyxcbiAgICAgICAgc291cmNlSXA6ICcxOTIuMC4yLjEnLFxuICAgICAgICB1c2VyQWdlbnQ6ICdhZ2VudCdcbiAgICAgIH0sXG4gICAgICByZXF1ZXN0SWQ6ICdpZCcsXG4gICAgICByb3V0ZUtleTogYCR7bWV0aG9kfSAke3BhdGh9YCxcbiAgICAgIHN0YWdlOiAnJGRlZmF1bHQnLFxuICAgICAgdGltZTogJzEyL01hci8yMDIwOjE5OjAzOjU4ICswMDAwJyxcbiAgICAgIHRpbWVFcG9jaDogMTU4MzM0ODYzODM5MFxuICAgIH0sXG4gICAgYm9keTogYm9keSA/IEpTT04uc3RyaW5naWZ5KGJvZHkpIDogdW5kZWZpbmVkLFxuICAgIHF1ZXJ5U3RyaW5nUGFyYW1ldGVycyxcbiAgICBpc0Jhc2U2NEVuY29kZWQ6IGZhbHNlXG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdQT1NUIC9hcHBvaW50bWVudHMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBjcmVhdGUgYSBuZXcgYXBwb2ludG1lbnQgc3VjY2Vzc2Z1bGx5JywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgZnV0dXJlRGF0ZSA9IG5ldyBEYXRlKCk7XG4gICAgICBmdXR1cmVEYXRlLnNldERhdGUoZnV0dXJlRGF0ZS5nZXREYXRlKCkgKyAxKTtcbiAgICAgIFxuICAgICAgY29uc3QgYXBwb2ludG1lbnREYXRhID0ge1xuICAgICAgICBjbGllbnRJZDogJ2NsaWVudC0xMjMnLFxuICAgICAgICB0aGVyYXBpc3RJZDogJ3RoZXJhcGlzdC00NTYnLFxuICAgICAgICBzY2hlZHVsZURhdGU6IGZ1dHVyZURhdGUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgZHVyYXRpb246IDMwLFxuICAgICAgICB2aWRlb0xpbms6ICdodHRwczovL21lZXQuZXhhbXBsZS5jb20vcm9vbTEyMycsXG4gICAgICAgIHBheW1lbnRJZDogJ3BheW1lbnQtNzg5JyxcbiAgICAgICAgcGF5bWVudFN0YXR1czogJ3BhaWQnLFxuICAgICAgICBwYXltZW50QW1vdW50OiAxMDAsXG4gICAgICAgIG5vdGVzOiAnUmVndWxhciBjaGVja3VwJyxcbiAgICAgICAgc3ltcHRvbXM6IFsnaGVhZGFjaGUnLCAnZmF0aWd1ZSddXG4gICAgICB9O1xuXG4gICAgICBjb25zdCBldmVudCA9IG1vY2tFdmVudCgnL2FwcG9pbnRtZW50cycsICdQT1NUJywgYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChyZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDEpO1xuICAgICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgICAgZXhwZWN0KGJvZHkubWVzc2FnZSkudG9CZSgnQXBwb2ludG1lbnQgY3JlYXRlZCBzdWNjZXNzZnVsbHknKTtcbiAgICAgIGV4cGVjdChib2R5LmFwcG9pbnRtZW50SWQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QodHlwZW9mIGJvZHkuYXBwb2ludG1lbnRJZCkudG9CZSgnc3RyaW5nJyk7XG4gICAgfSk7XG5cbiAgICBpdCgnc2hvdWxkIGhhbmRsZSBhcHBvaW50bWVudCBjcmVhdGlvbiB3aXRoIG1pbmltYWwgZGF0YScsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IGZ1dHVyZURhdGUgPSBuZXcgRGF0ZSgpO1xuICAgICAgZnV0dXJlRGF0ZS5zZXREYXRlKGZ1dHVyZURhdGUuZ2V0RGF0ZSgpICsgMik7XG4gICAgICBcbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50RGF0YSA9IHtcbiAgICAgICAgY2xpZW50SWQ6ICdjbGllbnQtNDU2JyxcbiAgICAgICAgdGhlcmFwaXN0SWQ6ICd0aGVyYXBpc3QtNzg5JyxcbiAgICAgICAgc2NoZWR1bGVEYXRlOiBmdXR1cmVEYXRlLnRvSVNPU3RyaW5nKClcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzJywgJ1BPU1QnLCBhcHBvaW50bWVudERhdGEpO1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgaGFuZGxlcihldmVudCwgbW9ja0NvbnRleHQpIGFzIGFueTtcbiAgICAgIFxuICAgICAgZXhwZWN0KHJlc3VsdC5zdGF0dXNDb2RlKS50b0JlKDIwMSk7XG4gICAgICBjb25zdCBib2R5ID0gSlNPTi5wYXJzZShyZXN1bHQuYm9keSk7XG4gICAgICBleHBlY3QoYm9keS5tZXNzYWdlKS50b0JlKCdBcHBvaW50bWVudCBjcmVhdGVkIHN1Y2Nlc3NmdWxseScpO1xuICAgICAgZXhwZWN0KGJvZHkuYXBwb2ludG1lbnRJZCkudG9CZURlZmluZWQoKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgcmV0dXJuIGVucmljaGVkIHNuYWtlX2Nhc2UgZm9ybWF0IHdpdGggbmVzdGVkIG9iamVjdHMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBzdGFydFRpbWUgPSBuZXcgRGF0ZSgpO1xuICAgICAgc3RhcnRUaW1lLnNldERhdGUoc3RhcnRUaW1lLmdldERhdGUoKSArIDEpO1xuICAgICAgc3RhcnRUaW1lLnNldEhvdXJzKDEwLCAwLCAwLCAwKTtcbiAgICAgIFxuICAgICAgY29uc3QgZW5kVGltZSA9IG5ldyBEYXRlKHN0YXJ0VGltZSk7XG4gICAgICBlbmRUaW1lLnNldEhvdXJzKDExLCAwLCAwLCAwKTtcbiAgICAgIFxuICAgICAgY29uc3QgYXBwb2ludG1lbnREYXRhID0ge1xuICAgICAgICBjbGllbnRJZDogJzEnLFxuICAgICAgICB0aGVyYXBpc3RJZDogJzEnLFxuICAgICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgICBlbmRUaW1lOiBlbmRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIHR5cGU6ICdpbmRpdmlkdWFsJyxcbiAgICAgICAgbm90ZXM6ICdUZXN0IGFwcG9pbnRtZW50IGZvciBlbnJpY2hlZCBmb3JtYXQnXG4gICAgICB9O1xuXG4gICAgICBjb25zdCBldmVudCA9IG1vY2tFdmVudCgnL2FwcG9pbnRtZW50cycsICdQT1NUJywgYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChyZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDEpO1xuICAgICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgICAgXG4gICAgICAvLyBWZXJpZnkgc3VjY2VzcyByZXNwb25zZSBzdHJ1Y3R1cmVcbiAgICAgIGV4cGVjdChib2R5LnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG4gICAgICBleHBlY3QoYm9keS5kYXRhKS50b0JlRGVmaW5lZCgpO1xuICAgICAgXG4gICAgICBjb25zdCBhcHBvaW50bWVudCA9IGJvZHkuZGF0YTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IHNuYWtlX2Nhc2UgZmllbGQgbmFtZXMgKFJlcXVpcmVtZW50IDEpXG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuYXBwb2ludG1lbnRfaWQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0X2lkKS50b0JlKCcxJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50X2lkKS50b0JlKCcxJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuc2Vzc2lvbl90aW1lKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnZpZGVvX3Nlc3Npb25fbmFtZSkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jcmVhdGVkX2F0KS50b0JlRGVmaW5lZCgpO1xuICAgICAgXG4gICAgICAvLyBWZXJpZnkgZHVyYXRpb24gY2FsY3VsYXRpb24gKFJlcXVpcmVtZW50IDIpXG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuZHVyYXRpb24pLnRvQmUoNjApO1xuICAgICAgZXhwZWN0KHR5cGVvZiBhcHBvaW50bWVudC5kdXJhdGlvbikudG9CZSgnbnVtYmVyJyk7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSBzZXNzaW9uX3RvcGljIG1hcHBpbmcgKFJlcXVpcmVtZW50IDMpXG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQpLnRvSGF2ZVByb3BlcnR5KCdzZXNzaW9uX3RvcGljJyk7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSBjb21wdXRlZCBmaWVsZHMgYXQgcm9vdCBsZXZlbCAoUmVxdWlyZW1lbnRzIDQgJiA1KVxuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50KS50b0hhdmVQcm9wZXJ0eSgnY2xpZW50X25hbWUnKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudCkudG9IYXZlUHJvcGVydHkoJ2NsaWVudF9pbWFnZV9wYXRoJyk7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSBuZXN0ZWQgY2xpZW50IG9iamVjdCAoUmVxdWlyZW1lbnQgNilcbiAgICAgIGlmIChhcHBvaW50bWVudC5jbGllbnQpIHtcbiAgICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudCkudG9IYXZlUHJvcGVydHkoJ2lkJyk7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCduYW1lJyk7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdnZW5kZXInKTtcbiAgICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudCkudG9IYXZlUHJvcGVydHkoJ2RhdGVPZkJpcnRoJyk7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdwcm9maWxlUGhvdG8nKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IG5lc3RlZCB0aGVyYXBpc3Qgb2JqZWN0IChSZXF1aXJlbWVudCA3KVxuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdCkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCdpZCcpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdCkudG9IYXZlUHJvcGVydHkoJ25hbWUnKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCd0aXRsZScpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdCkudG9IYXZlUHJvcGVydHkoJ2xvY2F0aW9uJyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0KS50b0hhdmVQcm9wZXJ0eSgncHJvZmlsZVBob3RvJyk7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSBwcmVzZXJ2ZWQgZmllbGRzIChSZXF1aXJlbWVudCAxMClcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5zdGF0dXMpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQubm90ZXMpLnRvQmUoJ1Rlc3QgYXBwb2ludG1lbnQgZm9yIGVucmljaGVkIGZvcm1hdCcpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnR5cGUpLnRvQmUoJ2luZGl2aWR1YWwnKTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IGFsbCByZXF1aXJlZCByb290LWxldmVsIGZpZWxkcyBleGlzdCAoUmVxdWlyZW1lbnQgMTEpXG4gICAgICBjb25zdCByZXF1aXJlZEZpZWxkcyA9IFtcbiAgICAgICAgJ2FwcG9pbnRtZW50X2lkJywgJ3RoZXJhcGlzdF9pZCcsICdjbGllbnRfaWQnLCAnc2Vzc2lvbl90aW1lJyxcbiAgICAgICAgJ2R1cmF0aW9uJywgJ3N0YXR1cycsICdzZXNzaW9uX3RvcGljJywgJ2NsaWVudF9uYW1lJywgJ2NsaWVudF9pbWFnZV9wYXRoJyxcbiAgICAgICAgJ25vdGVzJywgJ3ZpZGVvX3Nlc3Npb25fbmFtZScsICdjcmVhdGVkX2F0J1xuICAgICAgXTtcbiAgICAgIFxuICAgICAgcmVxdWlyZWRGaWVsZHMuZm9yRWFjaChmaWVsZCA9PiB7XG4gICAgICAgIGV4cGVjdChhcHBvaW50bWVudCkudG9IYXZlUHJvcGVydHkoZmllbGQpO1xuICAgICAgfSk7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSBubyBjYW1lbENhc2UgZmllbGRzIGFyZSBwcmVzZW50XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuYXBwb2ludG1lbnRJZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdElkKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50SWQpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5zdGFydFRpbWUpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC52aWRlb1Jvb21JZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNyZWF0ZWRBdCkudG9CZVVuZGVmaW5lZCgpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnR0VUIC9hcHBvaW50bWVudHMnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCByZXRyaWV2ZSBhbGwgYXBwb2ludG1lbnRzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgZXZlbnQgPSBtb2NrRXZlbnQoJy9hcHBvaW50bWVudHMnLCAnR0VUJyk7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QocmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IGJvZHkgPSBKU09OLnBhcnNlKHJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChib2R5LmFwcG9pbnRtZW50cykudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChBcnJheS5pc0FycmF5KGJvZHkuYXBwb2ludG1lbnRzKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgZmlsdGVyIGFwcG9pbnRtZW50cyBieSBzdGF0dXMnLCBhc3luYyAoKSA9PiB7XG4gICAgICBjb25zdCBldmVudCA9IG1vY2tFdmVudCgnL2FwcG9pbnRtZW50cycsICdHRVQnLCB1bmRlZmluZWQsIHtcbiAgICAgICAgc3RhdHVzOiAnc2NoZWR1bGVkJ1xuICAgICAgfSk7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QocmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IGJvZHkgPSBKU09OLnBhcnNlKHJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChib2R5LmFwcG9pbnRtZW50cykudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChBcnJheS5pc0FycmF5KGJvZHkuYXBwb2ludG1lbnRzKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgZmlsdGVyIGFwcG9pbnRtZW50cyBieSBtdWx0aXBsZSBzdGF0dXNlcycsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzJywgJ0dFVCcsIHVuZGVmaW5lZCwge1xuICAgICAgICBzdGF0dXM6ICdzY2hlZHVsZWQsY29uZmlybWVkJ1xuICAgICAgfSk7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QocmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IGJvZHkgPSBKU09OLnBhcnNlKHJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChib2R5LmFwcG9pbnRtZW50cykudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChBcnJheS5pc0FycmF5KGJvZHkuYXBwb2ludG1lbnRzKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgZmlsdGVyIGFwcG9pbnRtZW50cyBieSBkYXRlIHJhbmdlJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgZnJvbURhdGUgPSBuZXcgRGF0ZSgpO1xuICAgICAgY29uc3QgdG9EYXRlID0gbmV3IERhdGUoKTtcbiAgICAgIHRvRGF0ZS5zZXREYXRlKHRvRGF0ZS5nZXREYXRlKCkgKyA3KTtcbiAgICAgIFxuICAgICAgY29uc3QgZXZlbnQgPSBtb2NrRXZlbnQoJy9hcHBvaW50bWVudHMnLCAnR0VUJywgdW5kZWZpbmVkLCB7XG4gICAgICAgIGZyb21EYXRlOiBmcm9tRGF0ZS50b0lTT1N0cmluZygpLFxuICAgICAgICB0b0RhdGU6IHRvRGF0ZS50b0lTT1N0cmluZygpXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChyZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDApO1xuICAgICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgICAgZXhwZWN0KGJvZHkuYXBwb2ludG1lbnRzKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KEFycmF5LmlzQXJyYXkoYm9keS5hcHBvaW50bWVudHMpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnR0VUIC9hcHBvaW50bWVudHMvY2xpZW50JywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmV0cmlldmUgYXBwb2ludG1lbnRzIGZvciBhIHNwZWNpZmljIGNsaWVudCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzL2NsaWVudCcsICdHRVQnLCB1bmRlZmluZWQsIHtcbiAgICAgICAgY2xpZW50SWQ6ICdjbGllbnQtMTIzJ1xuICAgICAgfSk7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QocmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IGJvZHkgPSBKU09OLnBhcnNlKHJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChib2R5LmFwcG9pbnRtZW50cykudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChBcnJheS5pc0FycmF5KGJvZHkuYXBwb2ludG1lbnRzKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgZmlsdGVyIGNsaWVudCBhcHBvaW50bWVudHMgYnkgc3RhdHVzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgZXZlbnQgPSBtb2NrRXZlbnQoJy9hcHBvaW50bWVudHMvY2xpZW50JywgJ0dFVCcsIHVuZGVmaW5lZCwge1xuICAgICAgICBjbGllbnRJZDogJ2NsaWVudC0xMjMnLFxuICAgICAgICBzdGF0dXM6ICdzY2hlZHVsZWQnXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChyZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDApO1xuICAgICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgICAgZXhwZWN0KGJvZHkuYXBwb2ludG1lbnRzKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KEFycmF5LmlzQXJyYXkoYm9keS5hcHBvaW50bWVudHMpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnR0VUIC9hcHBvaW50bWVudHMvdGhlcmFwaXN0JywgKCkgPT4ge1xuICAgIGl0KCdzaG91bGQgcmV0cmlldmUgYXBwb2ludG1lbnRzIGZvciBhIHNwZWNpZmljIHRoZXJhcGlzdCcsIGFzeW5jICgpID0+IHtcbiAgICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzL3RoZXJhcGlzdCcsICdHRVQnLCB1bmRlZmluZWQsIHtcbiAgICAgICAgdGhlcmFwaXN0SWQ6ICd0aGVyYXBpc3QtNDU2J1xuICAgICAgfSk7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QocmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IGJvZHkgPSBKU09OLnBhcnNlKHJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChib2R5LmFwcG9pbnRtZW50cykudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChBcnJheS5pc0FycmF5KGJvZHkuYXBwb2ludG1lbnRzKSkudG9CZSh0cnVlKTtcbiAgICB9KTtcblxuICAgIGl0KCdzaG91bGQgZmlsdGVyIHRoZXJhcGlzdCBhcHBvaW50bWVudHMgYnkgc3RhdHVzJywgYXN5bmMgKCkgPT4ge1xuICAgICAgY29uc3QgZXZlbnQgPSBtb2NrRXZlbnQoJy9hcHBvaW50bWVudHMvdGhlcmFwaXN0JywgJ0dFVCcsIHVuZGVmaW5lZCwge1xuICAgICAgICB0aGVyYXBpc3RJZDogJ3RoZXJhcGlzdC00NTYnLFxuICAgICAgICBzdGF0dXM6ICdjb21wbGV0ZWQnXG4gICAgICB9KTtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChyZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDApO1xuICAgICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgICAgZXhwZWN0KGJvZHkuYXBwb2ludG1lbnRzKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KEFycmF5LmlzQXJyYXkoYm9keS5hcHBvaW50bWVudHMpKS50b0JlKHRydWUpO1xuICAgIH0pO1xuICB9KTtcblxuICBkZXNjcmliZSgnREVMRVRFIC9hcHBvaW50bWVudHMve2lkfS9jYW5jZWwnLCAoKSA9PiB7XG4gICAgaXQoJ3Nob3VsZCBjYW5jZWwgYXBwb2ludG1lbnQgYW5kIHJldHVybiBlbnJpY2hlZCBzbmFrZV9jYXNlIGZvcm1hdCcsIGFzeW5jICgpID0+IHtcbiAgICAgIC8vIEZpcnN0IGNyZWF0ZSBhbiBhcHBvaW50bWVudCB0byBjYW5jZWxcbiAgICAgIGNvbnN0IHN0YXJ0VGltZSA9IG5ldyBEYXRlKCk7XG4gICAgICBzdGFydFRpbWUuc2V0RGF0ZShzdGFydFRpbWUuZ2V0RGF0ZSgpICsgMSk7XG4gICAgICBzdGFydFRpbWUuc2V0SG91cnMoMTQsIDAsIDAsIDApO1xuICAgICAgXG4gICAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgICAgIGVuZFRpbWUuc2V0SG91cnMoMTUsIDAsIDAsIDApO1xuICAgICAgXG4gICAgICBjb25zdCBhcHBvaW50bWVudERhdGEgPSB7XG4gICAgICAgIGNsaWVudElkOiAnMScsXG4gICAgICAgIHRoZXJhcGlzdElkOiAnMScsXG4gICAgICAgIHN0YXJ0VGltZTogc3RhcnRUaW1lLnRvSVNPU3RyaW5nKCksXG4gICAgICAgIGVuZFRpbWU6IGVuZFRpbWUudG9JU09TdHJpbmcoKSxcbiAgICAgICAgdHlwZTogJ2luZGl2aWR1YWwnLFxuICAgICAgICBub3RlczogJ1Rlc3QgYXBwb2ludG1lbnQgZm9yIGNhbmNlbCBlbmRwb2ludCdcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IGNyZWF0ZUV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzJywgJ1BPU1QnLCBhcHBvaW50bWVudERhdGEpO1xuICAgICAgY29uc3QgY3JlYXRlUmVzdWx0ID0gYXdhaXQgaGFuZGxlcihjcmVhdGVFdmVudCwgbW9ja0NvbnRleHQpIGFzIGFueTtcbiAgICAgIFxuICAgICAgZXhwZWN0KGNyZWF0ZVJlc3VsdC5zdGF0dXNDb2RlKS50b0JlKDIwMSk7XG4gICAgICBjb25zdCBjcmVhdGVCb2R5ID0gSlNPTi5wYXJzZShjcmVhdGVSZXN1bHQuYm9keSk7XG4gICAgICBjb25zdCBhcHBvaW50bWVudElkID0gY3JlYXRlQm9keS5kYXRhLmFwcG9pbnRtZW50X2lkO1xuICAgICAgXG4gICAgICAvLyBDYW5jZWwgdGhlIGFwcG9pbnRtZW50XG4gICAgICBjb25zdCBjYW5jZWxCb2R5ID0ge1xuICAgICAgICBjYW5jZWxsYXRpb25SZWFzb246ICdUZXN0aW5nIGNhbmNlbCBlbmRwb2ludCBlbnJpY2hlZCBmb3JtYXQnXG4gICAgICB9O1xuICAgICAgXG4gICAgICBjb25zdCBjYW5jZWxFdmVudCA9IG1vY2tFdmVudChcbiAgICAgICAgYC9hcHBvaW50bWVudHMvJHthcHBvaW50bWVudElkfS9jYW5jZWxgLFxuICAgICAgICAnREVMRVRFJyxcbiAgICAgICAgY2FuY2VsQm9keSxcbiAgICAgICAgeyBjbGllbnRJZDogJzEnIH1cbiAgICAgICk7XG4gICAgICBjb25zdCBjYW5jZWxSZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGNhbmNlbEV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QoY2FuY2VsUmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IHJlc3BvbnNlQm9keSA9IEpTT04ucGFyc2UoY2FuY2VsUmVzdWx0LmJvZHkpO1xuICAgICAgXG4gICAgICAvLyBWZXJpZnkgc3VjY2VzcyByZXNwb25zZSBzdHJ1Y3R1cmVcbiAgICAgIGV4cGVjdChyZXNwb25zZUJvZHkuc3VjY2VzcykudG9CZSh0cnVlKTtcbiAgICAgIGV4cGVjdChyZXNwb25zZUJvZHkubWVzc2FnZSkudG9CZSgnQXBwb2ludG1lbnQgY2FuY2VsbGVkIHN1Y2Nlc3NmdWxseScpO1xuICAgICAgZXhwZWN0KHJlc3BvbnNlQm9keS5kYXRhKS50b0JlRGVmaW5lZCgpO1xuICAgICAgXG4gICAgICBjb25zdCBjYW5jZWxsZWQgPSByZXNwb25zZUJvZHkuZGF0YTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IHNuYWtlX2Nhc2UgZmllbGQgbmFtZXMgKFJlcXVpcmVtZW50IDEpXG4gICAgICBleHBlY3QoY2FuY2VsbGVkLmFwcG9pbnRtZW50X2lkKS50b0JlKGFwcG9pbnRtZW50SWQpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC50aGVyYXBpc3RfaWQpLnRvQmUoJzEnKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQuY2xpZW50X2lkKS50b0JlKCcxJyk7XG4gICAgICBleHBlY3QoY2FuY2VsbGVkLnNlc3Npb25fdGltZSkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQudmlkZW9fc2Vzc2lvbl9uYW1lKS50b0JlRGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jcmVhdGVkX2F0KS50b0JlRGVmaW5lZCgpO1xuICAgICAgXG4gICAgICAvLyBWZXJpZnkgZHVyYXRpb24gY2FsY3VsYXRpb24gKFJlcXVpcmVtZW50IDIpXG4gICAgICBleHBlY3QoY2FuY2VsbGVkLmR1cmF0aW9uKS50b0JlKDYwKTtcbiAgICAgIGV4cGVjdCh0eXBlb2YgY2FuY2VsbGVkLmR1cmF0aW9uKS50b0JlKCdudW1iZXInKTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IHNlc3Npb25fdG9waWMgbWFwcGluZyAoUmVxdWlyZW1lbnQgMylcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQpLnRvSGF2ZVByb3BlcnR5KCdzZXNzaW9uX3RvcGljJyk7XG4gICAgICBcbiAgICAgIC8vIFZlcmlmeSBjb21wdXRlZCBmaWVsZHMgYXQgcm9vdCBsZXZlbCAoUmVxdWlyZW1lbnRzIDQgJiA1KVxuICAgICAgZXhwZWN0KGNhbmNlbGxlZCkudG9IYXZlUHJvcGVydHkoJ2NsaWVudF9uYW1lJyk7XG4gICAgICBleHBlY3QoY2FuY2VsbGVkKS50b0hhdmVQcm9wZXJ0eSgnY2xpZW50X2ltYWdlX3BhdGgnKTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IG5lc3RlZCBjbGllbnQgb2JqZWN0IChSZXF1aXJlbWVudCA2KVxuICAgICAgaWYgKGNhbmNlbGxlZC5jbGllbnQpIHtcbiAgICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdpZCcpO1xuICAgICAgICBleHBlY3QoY2FuY2VsbGVkLmNsaWVudCkudG9IYXZlUHJvcGVydHkoJ25hbWUnKTtcbiAgICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdnZW5kZXInKTtcbiAgICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jbGllbnQpLnRvSGF2ZVByb3BlcnR5KCdkYXRlT2ZCaXJ0aCcpO1xuICAgICAgICBleHBlY3QoY2FuY2VsbGVkLmNsaWVudCkudG9IYXZlUHJvcGVydHkoJ3Byb2ZpbGVQaG90bycpO1xuICAgICAgfVxuICAgICAgXG4gICAgICAvLyBWZXJpZnkgbmVzdGVkIHRoZXJhcGlzdCBvYmplY3QgKFJlcXVpcmVtZW50IDcpXG4gICAgICBleHBlY3QoY2FuY2VsbGVkLnRoZXJhcGlzdCkudG9CZURlZmluZWQoKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQudGhlcmFwaXN0KS50b0hhdmVQcm9wZXJ0eSgnaWQnKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQudGhlcmFwaXN0KS50b0hhdmVQcm9wZXJ0eSgnbmFtZScpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCd0aXRsZScpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCdsb2NhdGlvbicpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC50aGVyYXBpc3QpLnRvSGF2ZVByb3BlcnR5KCdwcm9maWxlUGhvdG8nKTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IGNhbmNlbGxhdGlvbiBmaWVsZHMgKFJlcXVpcmVtZW50IDEwKVxuICAgICAgZXhwZWN0KGNhbmNlbGxlZC5zdGF0dXMpLnRvQmUoJ2NhbmNlbGxlZCcpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jYW5jZWxsZWRfYXQpLnRvQmVEZWZpbmVkKCk7XG4gICAgICBleHBlY3QoY2FuY2VsbGVkLmNhbmNlbGxlZF9ieSkudG9CZSgnMScpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jYW5jZWxsYXRpb25fcmVhc29uKS50b0JlKCdUZXN0aW5nIGNhbmNlbCBlbmRwb2ludCBlbnJpY2hlZCBmb3JtYXQnKTtcbiAgICAgIFxuICAgICAgLy8gVmVyaWZ5IGFsbCByZXF1aXJlZCByb290LWxldmVsIGZpZWxkcyBleGlzdCAoUmVxdWlyZW1lbnQgMTEpXG4gICAgICBjb25zdCByZXF1aXJlZEZpZWxkcyA9IFtcbiAgICAgICAgJ2FwcG9pbnRtZW50X2lkJywgJ3RoZXJhcGlzdF9pZCcsICdjbGllbnRfaWQnLCAnc2Vzc2lvbl90aW1lJyxcbiAgICAgICAgJ2R1cmF0aW9uJywgJ3N0YXR1cycsICdzZXNzaW9uX3RvcGljJywgJ2NsaWVudF9uYW1lJywgJ2NsaWVudF9pbWFnZV9wYXRoJyxcbiAgICAgICAgJ25vdGVzJywgJ3ZpZGVvX3Nlc3Npb25fbmFtZScsICdjcmVhdGVkX2F0J1xuICAgICAgXTtcbiAgICAgIFxuICAgICAgcmVxdWlyZWRGaWVsZHMuZm9yRWFjaChmaWVsZCA9PiB7XG4gICAgICAgIGV4cGVjdChjYW5jZWxsZWQpLnRvSGF2ZVByb3BlcnR5KGZpZWxkKTtcbiAgICAgIH0pO1xuICAgICAgXG4gICAgICAvLyBWZXJpZnkgbm8gY2FtZWxDYXNlIGZpZWxkcyBhcmUgcHJlc2VudFxuICAgICAgZXhwZWN0KGNhbmNlbGxlZC5hcHBvaW50bWVudElkKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgICBleHBlY3QoY2FuY2VsbGVkLnRoZXJhcGlzdElkKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgICBleHBlY3QoY2FuY2VsbGVkLmNsaWVudElkKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgICBleHBlY3QoY2FuY2VsbGVkLnN0YXJ0VGltZSkudG9CZVVuZGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC52aWRlb1Jvb21JZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgICAgZXhwZWN0KGNhbmNlbGxlZC5jcmVhdGVkQXQpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQuY2FuY2VsbGVkQXQpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQuY2FuY2VsbGVkQnkpLnRvQmVVbmRlZmluZWQoKTtcbiAgICAgIGV4cGVjdChjYW5jZWxsZWQuY2FuY2VsbGF0aW9uUmVhc29uKS50b0JlVW5kZWZpbmVkKCk7XG4gICAgfSk7XG4gIH0pO1xuXG4gIGRlc2NyaWJlKCdGdWxsIGFwcG9pbnRtZW50IGxpZmVjeWNsZScsICgpID0+IHtcbiAgICBsZXQgYXBwb2ludG1lbnRJZDogc3RyaW5nO1xuXG4gICAgaXQoJ3Nob3VsZCBjcmVhdGUsIHJldHJpZXZlLCB1cGRhdGUsIGFuZCBjYW5jZWwgYW4gYXBwb2ludG1lbnQnLCBhc3luYyAoKSA9PiB7XG4gICAgICAvLyBDcmVhdGUgYXBwb2ludG1lbnRcbiAgICAgIGNvbnN0IGZ1dHVyZURhdGUgPSBuZXcgRGF0ZSgpO1xuICAgICAgZnV0dXJlRGF0ZS5zZXREYXRlKGZ1dHVyZURhdGUuZ2V0RGF0ZSgpICsgMyk7XG4gICAgICBcbiAgICAgIGNvbnN0IGFwcG9pbnRtZW50RGF0YSA9IHtcbiAgICAgICAgY2xpZW50SWQ6ICdjbGllbnQtbGlmZWN5Y2xlLXRlc3QnLFxuICAgICAgICB0aGVyYXBpc3RJZDogJ3RoZXJhcGlzdC1saWZlY3ljbGUtdGVzdCcsXG4gICAgICAgIHNjaGVkdWxlRGF0ZTogZnV0dXJlRGF0ZS50b0lTT1N0cmluZygpLFxuICAgICAgICBkdXJhdGlvbjogNDUsXG4gICAgICAgIG5vdGVzOiAnTGlmZWN5Y2xlIHRlc3QgYXBwb2ludG1lbnQnXG4gICAgICB9O1xuXG4gICAgICBjb25zdCBjcmVhdGVFdmVudCA9IG1vY2tFdmVudCgnL2FwcG9pbnRtZW50cycsICdQT1NUJywgYXBwb2ludG1lbnREYXRhKTtcbiAgICAgIGNvbnN0IGNyZWF0ZVJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoY3JlYXRlRXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChjcmVhdGVSZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDEpO1xuICAgICAgY29uc3QgY3JlYXRlQm9keSA9IEpTT04ucGFyc2UoY3JlYXRlUmVzdWx0LmJvZHkpO1xuICAgICAgYXBwb2ludG1lbnRJZCA9IGNyZWF0ZUJvZHkuYXBwb2ludG1lbnRJZDtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudElkKS50b0JlRGVmaW5lZCgpO1xuXG4gICAgICAvLyBSZXRyaWV2ZSBhcHBvaW50bWVudFxuICAgICAgY29uc3QgZ2V0RXZlbnQgPSBtb2NrRXZlbnQoYC9hcHBvaW50bWVudHMvJHthcHBvaW50bWVudElkfWAsICdHRVQnKTtcbiAgICAgIGNvbnN0IGdldFJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZ2V0RXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdChnZXRSZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDApO1xuICAgICAgY29uc3QgYXBwb2ludG1lbnQgPSBKU09OLnBhcnNlKGdldFJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC5hcHBvaW50bWVudElkKS50b0JlKGFwcG9pbnRtZW50SWQpO1xuICAgICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudElkKS50b0JlKCdjbGllbnQtbGlmZWN5Y2xlLXRlc3QnKTtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3RJZCkudG9CZSgndGhlcmFwaXN0LWxpZmVjeWNsZS10ZXN0Jyk7XG4gICAgICBleHBlY3QoYXBwb2ludG1lbnQuYXBwb2ludG1lbnRTdGF0dXMpLnRvQmUoJ3NjaGVkdWxlZCcpO1xuXG4gICAgICAvLyBVcGRhdGUgYXBwb2ludG1lbnRcbiAgICAgIGNvbnN0IHVwZGF0ZURhdGEgPSB7XG4gICAgICAgIGFwcG9pbnRtZW50U3RhdHVzOiAnY29uZmlybWVkJyxcbiAgICAgICAgdmlkZW9MaW5rOiAnaHR0cHM6Ly9tZWV0LmV4YW1wbGUuY29tL3VwZGF0ZWQtcm9vbScsXG4gICAgICAgIG5vdGVzOiAnVXBkYXRlZCBub3RlcyBmb3IgbGlmZWN5Y2xlIHRlc3QnXG4gICAgICB9O1xuXG4gICAgICBjb25zdCB1cGRhdGVFdmVudCA9IG1vY2tFdmVudChgL2FwcG9pbnRtZW50cy8ke2FwcG9pbnRtZW50SWR9YCwgJ1BVVCcsIHVwZGF0ZURhdGEpO1xuICAgICAgY29uc3QgdXBkYXRlUmVzdWx0ID0gYXdhaXQgaGFuZGxlcih1cGRhdGVFdmVudCwgbW9ja0NvbnRleHQpIGFzIGFueTtcbiAgICAgIFxuICAgICAgZXhwZWN0KHVwZGF0ZVJlc3VsdC5zdGF0dXNDb2RlKS50b0JlKDIwMCk7XG4gICAgICBjb25zdCB1cGRhdGVCb2R5ID0gSlNPTi5wYXJzZSh1cGRhdGVSZXN1bHQuYm9keSk7XG4gICAgICBleHBlY3QodXBkYXRlQm9keS5tZXNzYWdlKS50b0JlKCdBcHBvaW50bWVudCB1cGRhdGVkIHN1Y2Nlc3NmdWxseScpO1xuXG4gICAgICAvLyBDYW5jZWwgYXBwb2ludG1lbnRcbiAgICAgIGNvbnN0IGNhbmNlbEV2ZW50ID0gbW9ja0V2ZW50KGAvYXBwb2ludG1lbnRzLyR7YXBwb2ludG1lbnRJZH1gLCAnREVMRVRFJywgdW5kZWZpbmVkLCB7XG4gICAgICAgIGNsaWVudElkOiAnY2xpZW50LWxpZmVjeWNsZS10ZXN0J1xuICAgICAgfSk7XG4gICAgICBjb25zdCBjYW5jZWxSZXN1bHQgPSBhd2FpdCBoYW5kbGVyKGNhbmNlbEV2ZW50LCBtb2NrQ29udGV4dCkgYXMgYW55O1xuICAgICAgXG4gICAgICBleHBlY3QoY2FuY2VsUmVzdWx0LnN0YXR1c0NvZGUpLnRvQmUoMjAwKTtcbiAgICAgIGNvbnN0IGNhbmNlbEJvZHkgPSBKU09OLnBhcnNlKGNhbmNlbFJlc3VsdC5ib2R5KTtcbiAgICAgIGV4cGVjdChjYW5jZWxCb2R5Lm1lc3NhZ2UpLnRvQmUoJ0FwcG9pbnRtZW50IGNhbmNlbGxlZCBzdWNjZXNzZnVsbHknKTtcblxuICAgICAgLy8gVmVyaWZ5IGFwcG9pbnRtZW50IGlzIGNhbmNlbGxlZFxuICAgICAgY29uc3QgdmVyaWZ5RXZlbnQgPSBtb2NrRXZlbnQoYC9hcHBvaW50bWVudHMvJHthcHBvaW50bWVudElkfWAsICdHRVQnKTtcbiAgICAgIGNvbnN0IHZlcmlmeVJlc3VsdCA9IGF3YWl0IGhhbmRsZXIodmVyaWZ5RXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgICBcbiAgICAgIGV4cGVjdCh2ZXJpZnlSZXN1bHQuc3RhdHVzQ29kZSkudG9CZSgyMDApO1xuICAgICAgY29uc3QgdmVyaWZpZWRBcHBvaW50bWVudCA9IEpTT04ucGFyc2UodmVyaWZ5UmVzdWx0LmJvZHkpO1xuICAgICAgZXhwZWN0KHZlcmlmaWVkQXBwb2ludG1lbnQuYXBwb2ludG1lbnRTdGF0dXMpLnRvQmUoJ2NhbmNlbGxlZCcpO1xuICAgICAgZXhwZWN0KHZlcmlmaWVkQXBwb2ludG1lbnQuY2FuY2VsbGVkQnkpLnRvQmUoJ2NsaWVudC1saWZlY3ljbGUtdGVzdCcpO1xuICAgICAgZXhwZWN0KHZlcmlmaWVkQXBwb2ludG1lbnQuY2FuY2VsbGVkQXQpLnRvQmVEZWZpbmVkKCk7XG4gICAgfSk7XG4gIH0pO1xufSk7XG4iXX0=