"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const globals_1 = require("@jest/globals");
const handler_1 = require("../../../../src/lambdas/appointments/src/handler");
const prisma_service_1 = require("../../../../src/lib/prisma-service");
// Mock Prisma
globals_1.jest.mock('../../../../src/lib/prisma-service');
const mockPrisma = {
    appointment: {
        create: globals_1.jest.fn(),
        findUnique: globals_1.jest.fn(),
        findMany: globals_1.jest.fn(),
        findFirst: globals_1.jest.fn(),
        update: globals_1.jest.fn(),
    },
    user: {
        findUnique: globals_1.jest.fn(),
    },
};
prisma_service_1.getPrisma.mockReturnValue(mockPrisma);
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
(0, globals_1.describe)('POST /appointments - Enriched Response Format', () => {
    const mockEvent = (path, method, body) => ({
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
            requestId: 'test-request-id',
            routeKey: `${method} ${path}`,
            stage: '$default',
            time: '12/Mar/2020:19:03:58 +0000',
            timeEpoch: 1583348638390
        },
        body: body ? JSON.stringify(body) : undefined,
        isBase64Encoded: false
    });
    (0, globals_1.beforeEach)(() => {
        globals_1.jest.clearAllMocks();
        // Mock no scheduling conflicts
        mockPrisma.appointment.findFirst.mockResolvedValue(null);
    });
    (0, globals_1.it)('should return enriched snake_case format with nested objects (Requirement 9.5)', async () => {
        const startTime = new Date();
        startTime.setDate(startTime.getDate() + 1); // Tomorrow
        startTime.setHours(10, 0, 0, 0);
        const endTime = new Date(startTime);
        endTime.setHours(11, 0, 0, 0);
        const createdAt = new Date();
        // Mock the appointment creation
        const mockAppointment = {
            id: 100,
            therapistId: 1,
            clientId: 10,
            startTime,
            endTime,
            type: 'individual',
            status: 'scheduled',
            consultingReason: 'Anxiety Management',
            sessionFees: 150.00,
            totalFees: 165.00,
            notes: 'Test appointment for enriched format',
            videoRoomId: 'room_abc123',
            cancelledAt: null,
            cancelledBy: null,
            cancellationReason: '',
            createdAt,
            updatedAt: createdAt,
            client: {
                id: 10,
                firstName: 'John',
                lastName: 'Doe',
                gender: 'male',
                dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
                profilePhoto: 'https://example.com/photos/john.jpg',
            },
            therapist: {
                id: 1,
                firstName: 'Dr. Sarah',
                lastName: 'Smith',
                profilePhoto: 'https://example.com/photos/sarah.jpg',
                therapistProfile: {
                    title: 'Clinical Psychologist',
                    location: 'New York, NY',
                },
            },
        };
        mockPrisma.appointment.create.mockResolvedValue(mockAppointment);
        const appointmentData = {
            clientId: '10',
            therapistId: '1',
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
            type: 'individual',
            notes: 'Test appointment for enriched format'
        };
        const event = mockEvent('/appointments', 'POST', appointmentData);
        const result = await (0, handler_1.handler)(event, mockContext);
        (0, globals_1.expect)(result.statusCode).toBe(201);
        const body = JSON.parse(result.body);
        // Verify success response structure
        (0, globals_1.expect)(body.success).toBe(true);
        (0, globals_1.expect)(body.data).toBeDefined();
        const appointment = body.data;
        // Requirement 1: Verify snake_case field names
        (0, globals_1.expect)(appointment.appointment_id).toBe('100');
        (0, globals_1.expect)(appointment.therapist_id).toBe('1');
        (0, globals_1.expect)(appointment.client_id).toBe('10');
        (0, globals_1.expect)(appointment.session_time).toBeDefined();
        (0, globals_1.expect)(typeof appointment.session_time).toBe('string');
        (0, globals_1.expect)(appointment.video_session_name).toBe('room_abc123');
        (0, globals_1.expect)(appointment.created_at).toBeDefined();
        (0, globals_1.expect)(typeof appointment.created_at).toBe('string');
        // Requirement 2: Verify duration calculation
        (0, globals_1.expect)(appointment.duration).toBe(60);
        (0, globals_1.expect)(typeof appointment.duration).toBe('number');
        (0, globals_1.expect)(Number.isInteger(appointment.duration)).toBe(true);
        // Requirement 3: Verify session_topic mapping
        (0, globals_1.expect)(appointment.session_topic).toBe('Anxiety Management');
        // Requirements 4 & 5: Verify computed fields at root level
        (0, globals_1.expect)(appointment.client_name).toBe('John Doe');
        (0, globals_1.expect)(appointment.client_image_path).toBe('https://example.com/photos/john.jpg');
        // Requirement 6: Verify nested client object
        (0, globals_1.expect)(appointment.client).toBeDefined();
        (0, globals_1.expect)(appointment.client.id).toBe('10');
        (0, globals_1.expect)(appointment.client.name).toBe('John Doe');
        (0, globals_1.expect)(appointment.client.gender).toBe('male');
        (0, globals_1.expect)(appointment.client.dateOfBirth).toBeDefined();
        (0, globals_1.expect)(typeof appointment.client.dateOfBirth).toBe('string');
        (0, globals_1.expect)(appointment.client.profilePhoto).toBe('https://example.com/photos/john.jpg');
        // Requirement 7: Verify nested therapist object
        (0, globals_1.expect)(appointment.therapist).toBeDefined();
        (0, globals_1.expect)(appointment.therapist.id).toBe('1');
        (0, globals_1.expect)(appointment.therapist.name).toBe('Dr. Sarah Smith');
        (0, globals_1.expect)(appointment.therapist.title).toBe('Clinical Psychologist');
        (0, globals_1.expect)(appointment.therapist.location).toBe('New York, NY');
        (0, globals_1.expect)(appointment.therapist.profilePhoto).toBe('https://example.com/photos/sarah.jpg');
        // Requirement 10: Verify preserved fields
        (0, globals_1.expect)(appointment.status).toBe('scheduled');
        (0, globals_1.expect)(appointment.notes).toBe('Test appointment for enriched format');
        (0, globals_1.expect)(appointment.type).toBe('individual');
        (0, globals_1.expect)(appointment.session_fees).toBe(150.00);
        (0, globals_1.expect)(appointment.total_fees).toBe(165.00);
        (0, globals_1.expect)(appointment.cancelled_at).toBeNull();
        (0, globals_1.expect)(appointment.cancelled_by).toBeNull();
        (0, globals_1.expect)(appointment.cancellation_reason).toBe('');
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
        (0, globals_1.expect)(appointment.consultingReason).toBeUndefined();
    });
    (0, globals_1.it)('should calculate duration correctly for 30-minute appointments', async () => {
        const startTime = new Date();
        startTime.setDate(startTime.getDate() + 1); // Tomorrow
        startTime.setHours(9, 0, 0, 0);
        const endTime = new Date(startTime);
        endTime.setMinutes(30);
        const mockAppointment = {
            id: 101,
            therapistId: 1,
            clientId: 10,
            startTime,
            endTime,
            type: 'individual',
            status: 'scheduled',
            consultingReason: null,
            notes: '',
            videoRoomId: '',
            createdAt: new Date(),
            updatedAt: new Date(),
            cancelledAt: null,
            cancelledBy: null,
            cancellationReason: '',
            sessionFees: null,
            totalFees: null,
            client: {
                id: 10,
                firstName: 'John',
                lastName: 'Doe',
                gender: 'male',
                dateOfBirth: new Date('1990-01-01'),
                profilePhoto: null,
            },
            therapist: {
                id: 1,
                firstName: 'Dr. Sarah',
                lastName: 'Smith',
                profilePhoto: null,
                therapistProfile: null,
            },
        };
        mockPrisma.appointment.create.mockResolvedValue(mockAppointment);
        const appointmentData = {
            clientId: '10',
            therapistId: '1',
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
            type: 'individual'
        };
        const event = mockEvent('/appointments', 'POST', appointmentData);
        const result = await (0, handler_1.handler)(event, mockContext);
        (0, globals_1.expect)(result.statusCode).toBe(201);
        const body = JSON.parse(result.body);
        const appointment = body.data;
        // Requirement 2: Verify duration is calculated correctly for 30 minutes
        (0, globals_1.expect)(appointment.duration).toBe(30);
        (0, globals_1.expect)(Number.isInteger(appointment.duration)).toBe(true);
    });
    (0, globals_1.it)('should handle null therapist profile gracefully', async () => {
        const startTime = new Date();
        startTime.setDate(startTime.getDate() + 1); // Tomorrow
        startTime.setHours(10, 0, 0, 0);
        const endTime = new Date(startTime);
        endTime.setHours(11, 0, 0, 0);
        const mockAppointment = {
            id: 102,
            therapistId: 1,
            clientId: 10,
            startTime,
            endTime,
            type: 'individual',
            status: 'scheduled',
            consultingReason: null,
            notes: '',
            videoRoomId: '',
            createdAt: new Date(),
            updatedAt: new Date(),
            cancelledAt: null,
            cancelledBy: null,
            cancellationReason: '',
            sessionFees: null,
            totalFees: null,
            client: {
                id: 10,
                firstName: 'John',
                lastName: 'Doe',
                gender: 'male',
                dateOfBirth: new Date('1990-01-01'),
                profilePhoto: null,
            },
            therapist: {
                id: 1,
                firstName: 'Dr. Sarah',
                lastName: 'Smith',
                profilePhoto: null,
                therapistProfile: null, // No profile
            },
        };
        mockPrisma.appointment.create.mockResolvedValue(mockAppointment);
        const appointmentData = {
            clientId: '10',
            therapistId: '1',
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
            type: 'individual'
        };
        const event = mockEvent('/appointments', 'POST', appointmentData);
        const result = await (0, handler_1.handler)(event, mockContext);
        (0, globals_1.expect)(result.statusCode).toBe(201);
        const body = JSON.parse(result.body);
        const appointment = body.data;
        // Requirement 7.7: Verify null therapist profile handling
        (0, globals_1.expect)(appointment.therapist).toBeDefined();
        (0, globals_1.expect)(appointment.therapist.title).toBeNull();
        (0, globals_1.expect)(appointment.therapist.location).toBeNull();
        (0, globals_1.expect)(appointment.therapist.name).toBe('Dr. Sarah Smith');
        (0, globals_1.expect)(appointment.therapist.id).toBe('1');
    });
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicG9zdC1lbnJpY2hlZC1mb3JtYXQudGVzdC5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbInBvc3QtZW5yaWNoZWQtZm9ybWF0LnRlc3QudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFBQSwyQ0FBdUU7QUFDdkUsOEVBQTJFO0FBRTNFLHVFQUErRDtBQUUvRCxjQUFjO0FBQ2QsY0FBSSxDQUFDLElBQUksQ0FBQyxvQ0FBb0MsQ0FBQyxDQUFDO0FBRWhELE1BQU0sVUFBVSxHQUFHO0lBQ2pCLFdBQVcsRUFBRTtRQUNYLE1BQU0sRUFBRSxjQUFJLENBQUMsRUFBRSxFQUFFO1FBQ2pCLFVBQVUsRUFBRSxjQUFJLENBQUMsRUFBRSxFQUFFO1FBQ3JCLFFBQVEsRUFBRSxjQUFJLENBQUMsRUFBRSxFQUFFO1FBQ25CLFNBQVMsRUFBRSxjQUFJLENBQUMsRUFBRSxFQUFFO1FBQ3BCLE1BQU0sRUFBRSxjQUFJLENBQUMsRUFBRSxFQUFFO0tBQ2xCO0lBQ0QsSUFBSSxFQUFFO1FBQ0osVUFBVSxFQUFFLGNBQUksQ0FBQyxFQUFFLEVBQUU7S0FDdEI7Q0FDSyxDQUFDO0FBRVIsMEJBQXVCLENBQUMsZUFBZSxDQUFDLFVBQVUsQ0FBQyxDQUFDO0FBRXJELE1BQU0sV0FBVyxHQUFZO0lBQzNCLDhCQUE4QixFQUFFLEtBQUs7SUFDckMsWUFBWSxFQUFFLGVBQWU7SUFDN0IsZUFBZSxFQUFFLEdBQUc7SUFDcEIsa0JBQWtCLEVBQUUsOERBQThEO0lBQ2xGLGVBQWUsRUFBRSxLQUFLO0lBQ3RCLFlBQVksRUFBRSxpQkFBaUI7SUFDL0IsWUFBWSxFQUFFLDJCQUEyQjtJQUN6QyxhQUFhLEVBQUUsMEJBQTBCO0lBQ3pDLHdCQUF3QixFQUFFLEdBQUcsRUFBRSxDQUFDLEtBQUs7SUFDckMsSUFBSSxFQUFFLEdBQUcsRUFBRSxHQUFFLENBQUM7SUFDZCxJQUFJLEVBQUUsR0FBRyxFQUFFLEdBQUUsQ0FBQztJQUNkLE9BQU8sRUFBRSxHQUFHLEVBQUUsR0FBRSxDQUFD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QUMsR0FBRyxDQUFDLENBQUM7SUFDN0MsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDLENBQUMsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGRlc2NyaWJlLCBpdCwgZXhwZWN0LCBiZWZvcmVFYWNoLCBqZXN0IH0gZnJvbSAnQGplc3QvZ2xvYmFscyc7XG5pbXBvcnQgeyBoYW5kbGVyIH0gZnJvbSAnLi4vLi4vLi4vLi4vc3JjL2xhbWJkYXMvYXBwb2ludG1lbnRzL3NyYy9oYW5kbGVyJztcbmltcG9ydCB7IEFQSUdhdGV3YXlQcm94eUV2ZW50VjIsIENvbnRleHQgfSBmcm9tICdhd3MtbGFtYmRhJztcbmltcG9ydCB7IGdldFByaXNtYSB9IGZyb20gJy4uLy4uLy4uLy4uL3NyYy9saWIvcHJpc21hLXNlcnZpY2UnO1xuXG4vLyBNb2NrIFByaXNtYVxuamVzdC5tb2NrKCcuLi8uLi8uLi8uLi9zcmMvbGliL3ByaXNtYS1zZXJ2aWNlJyk7XG5cbmNvbnN0IG1vY2tQcmlzbWEgPSB7XG4gIGFwcG9pbnRtZW50OiB7XG4gICAgY3JlYXRlOiBqZXN0LmZuKCksXG4gICAgZmluZFVuaXF1ZTogamVzdC5mbigpLFxuICAgIGZpbmRNYW55OiBqZXN0LmZuKCksXG4gICAgZmluZEZpcnN0OiBqZXN0LmZuKCksXG4gICAgdXBkYXRlOiBqZXN0LmZuKCksXG4gIH0sXG4gIHVzZXI6IHtcbiAgICBmaW5kVW5pcXVlOiBqZXN0LmZuKCksXG4gIH0sXG59IGFzIGFueTtcblxuKGdldFByaXNtYSBhcyBqZXN0Lk1vY2spLm1vY2tSZXR1cm5WYWx1ZShtb2NrUHJpc21hKTtcblxuY29uc3QgbW9ja0NvbnRleHQ6IENvbnRleHQgPSB7XG4gIGNhbGxiYWNrV2FpdHNGb3JFbXB0eUV2ZW50TG9vcDogZmFsc2UsXG4gIGZ1bmN0aW9uTmFtZTogJ3Rlc3QtZnVuY3Rpb24nLFxuICBmdW5jdGlvblZlcnNpb246ICcxJyxcbiAgaW52b2tlZEZ1bmN0aW9uQXJuOiAnYXJuOmF3czpsYW1iZGE6dXMtZWFzdC0xOjEyMzQ1Njc4OTAxMjpmdW5jdGlvbjp0ZXN0LWZ1bmN0aW9uJyxcbiAgbWVtb3J5TGltaXRJbk1COiAnMTI4JyxcbiAgYXdzUmVxdWVzdElkOiAndGVzdC1yZXF1ZXN0LWlkJyxcbiAgbG9nR3JvdXBOYW1lOiAnL2F3cy9sYW1iZGEvdGVzdC1mdW5jdGlvbicsXG4gIGxvZ1N0cmVhbU5hbWU6ICcyMDI0LzAxLzAxL1skTEFURVNUXXRlc3QnLFxuICBnZXRSZW1haW5pbmdUaW1lSW5NaWxsaXM6ICgpID0+IDMwMDAwLFxuICBkb25lOiAoKSA9PiB7fSxcbiAgZmFpbDogKCkgPT4ge30sXG4gIHN1Y2NlZWQ6ICgpID0+IHt9LFxufTtcblxuZGVzY3JpYmUoJ1BPU1QgL2FwcG9pbnRtZW50cyAtIEVucmljaGVkIFJlc3BvbnNlIEZvcm1hdCcsICgpID0+IHtcbiAgY29uc3QgbW9ja0V2ZW50ID0gKFxuICAgIHBhdGg6IHN0cmluZyxcbiAgICBtZXRob2Q6IHN0cmluZyxcbiAgICBib2R5PzogYW55XG4gICk6IEFQSUdhdGV3YXlQcm94eUV2ZW50VjIgPT4gKHtcbiAgICB2ZXJzaW9uOiAnMi4wJyxcbiAgICByb3V0ZUtleTogYCR7bWV0aG9kfSAke3BhdGh9YCxcbiAgICByYXdQYXRoOiBwYXRoLFxuICAgIHJhd1F1ZXJ5U3RyaW5nOiAnJyxcbiAgICBoZWFkZXJzOiB7fSxcbiAgICByZXF1ZXN0Q29udGV4dDoge1xuICAgICAgYWNjb3VudElkOiAnMTIzNDU2Nzg5MDEyJyxcbiAgICAgIGFwaUlkOiAnYXBpLWlkJyxcbiAgICAgIGRvbWFpbk5hbWU6ICdpZC5leGVjdXRlLWFwaS51cy1lYXN0LTEuYW1hem9uYXdzLmNvbScsXG4gICAgICBkb21haW5QcmVmaXg6ICdpZCcsXG4gICAgICBodHRwOiB7XG4gICAgICAgIG1ldGhvZCxcbiAgICAgICAgcGF0aCxcbiAgICAgICAgcHJvdG9jb2w6ICdIVFRQLzEuMScsXG4gICAgICAgIHNvdXJjZUlwOiAnMTkyLjAuMi4xJyxcbiAgICAgICAgdXNlckFnZW50OiAnYWdlbnQnXG4gICAgICB9LFxuICAgICAgcmVxdWVzdElkOiAndGVzdC1yZXF1ZXN0LWlkJyxcbiAgICAgIHJvdXRlS2V5OiBgJHttZXRob2R9ICR7cGF0aH1gLFxuICAgICAgc3RhZ2U6ICckZGVmYXVsdCcsXG4gICAgICB0aW1lOiAnMTIvTWFyLzIwMjA6MTk6MDM6NTggKzAwMDAnLFxuICAgICAgdGltZUVwb2NoOiAxNTgzMzQ4NjM4MzkwXG4gICAgfSxcbiAgICBib2R5OiBib2R5ID8gSlNPTi5zdHJpbmdpZnkoYm9keSkgOiB1bmRlZmluZWQsXG4gICAgaXNCYXNlNjRFbmNvZGVkOiBmYWxzZVxuICB9KTtcblxuICBiZWZvcmVFYWNoKCgpID0+IHtcbiAgICBqZXN0LmNsZWFyQWxsTW9ja3MoKTtcbiAgICAvLyBNb2NrIG5vIHNjaGVkdWxpbmcgY29uZmxpY3RzXG4gICAgbW9ja1ByaXNtYS5hcHBvaW50bWVudC5maW5kRmlyc3QubW9ja1Jlc29sdmVkVmFsdWUobnVsbCk7XG4gIH0pO1xuXG4gIGl0KCdzaG91bGQgcmV0dXJuIGVucmljaGVkIHNuYWtlX2Nhc2UgZm9ybWF0IHdpdGggbmVzdGVkIG9iamVjdHMgKFJlcXVpcmVtZW50IDkuNSknLCBhc3luYyAoKSA9PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gbmV3IERhdGUoKTtcbiAgICBzdGFydFRpbWUuc2V0RGF0ZShzdGFydFRpbWUuZ2V0RGF0ZSgpICsgMSk7IC8vIFRvbW9ycm93XG4gICAgc3RhcnRUaW1lLnNldEhvdXJzKDEwLCAwLCAwLCAwKTtcbiAgICBcbiAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgICBlbmRUaW1lLnNldEhvdXJzKDExLCAwLCAwLCAwKTtcbiAgICBcbiAgICBjb25zdCBjcmVhdGVkQXQgPSBuZXcgRGF0ZSgpO1xuXG4gICAgLy8gTW9jayB0aGUgYXBwb2ludG1lbnQgY3JlYXRpb25cbiAgICBjb25zdCBtb2NrQXBwb2ludG1lbnQgPSB7XG4gICAgICBpZDogMTAwLFxuICAgICAgdGhlcmFwaXN0SWQ6IDEsXG4gICAgICBjbGllbnRJZDogMTAsXG4gICAgICBzdGFydFRpbWUsXG4gICAgICBlbmRUaW1lLFxuICAgICAgdHlwZTogJ2luZGl2aWR1YWwnLFxuICAgICAgc3RhdHVzOiAnc2NoZWR1bGVkJyxcbiAgICAgIGNvbnN1bHRpbmdSZWFzb246ICdBbnhpZXR5IE1hbmFnZW1lbnQnLFxuICAgICAgc2Vzc2lvbkZlZXM6IDE1MC4wMCxcbiAgICAgIHRvdGFsRmVlczogMTY1LjAwLFxuICAgICAgbm90ZXM6ICdUZXN0IGFwcG9pbnRtZW50IGZvciBlbnJpY2hlZCBmb3JtYXQnLFxuICAgICAgdmlkZW9Sb29tSWQ6ICdyb29tX2FiYzEyMycsXG4gICAgICBjYW5jZWxsZWRBdDogbnVsbCxcbiAgICAgIGNhbmNlbGxlZEJ5OiBudWxsLFxuICAgICAgY2FuY2VsbGF0aW9uUmVhc29uOiAnJyxcbiAgICAgIGNyZWF0ZWRBdCxcbiAgICAgIHVwZGF0ZWRBdDogY3JlYXRlZEF0LFxuICAgICAgY2xpZW50OiB7XG4gICAgICAgIGlkOiAxMCxcbiAgICAgICAgZmlyc3ROYW1lOiAnSm9obicsXG4gICAgICAgIGxhc3ROYW1lOiAnRG9lJyxcbiAgICAgICAgZ2VuZGVyOiAnbWFsZScsXG4gICAgICAgIGRhdGVPZkJpcnRoOiBuZXcgRGF0ZSgnMTk5MC0wMS0wMVQwMDowMDowMC4wMDBaJyksXG4gICAgICAgIHByb2ZpbGVQaG90bzogJ2h0dHBzOi8vZXhhbXBsZS5jb20vcGhvdG9zL2pvaG4uanBnJyxcbiAgICAgIH0sXG4gICAgICB0aGVyYXBpc3Q6IHtcbiAgICAgICAgaWQ6IDEsXG4gICAgICAgIGZpcnN0TmFtZTogJ0RyLiBTYXJhaCcsXG4gICAgICAgIGxhc3ROYW1lOiAnU21pdGgnLFxuICAgICAgICBwcm9maWxlUGhvdG86ICdodHRwczovL2V4YW1wbGUuY29tL3Bob3Rvcy9zYXJhaC5qcGcnLFxuICAgICAgICB0aGVyYXBpc3RQcm9maWxlOiB7XG4gICAgICAgICAgdGl0bGU6ICdDbGluaWNhbCBQc3ljaG9sb2dpc3QnLFxuICAgICAgICAgIGxvY2F0aW9uOiAnTmV3IFlvcmssIE5ZJyxcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgfTtcblxuICAgIG1vY2tQcmlzbWEuYXBwb2ludG1lbnQuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tBcHBvaW50bWVudCk7XG5cbiAgICBjb25zdCBhcHBvaW50bWVudERhdGEgPSB7XG4gICAgICBjbGllbnRJZDogJzEwJyxcbiAgICAgIHRoZXJhcGlzdElkOiAnMScsXG4gICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgZW5kVGltZTogZW5kVGltZS50b0lTT1N0cmluZygpLFxuICAgICAgdHlwZTogJ2luZGl2aWR1YWwnLFxuICAgICAgbm90ZXM6ICdUZXN0IGFwcG9pbnRtZW50IGZvciBlbnJpY2hlZCBmb3JtYXQnXG4gICAgfTtcblxuICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzJywgJ1BPU1QnLCBhcHBvaW50bWVudERhdGEpO1xuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgXG4gICAgZXhwZWN0KHJlc3VsdC5zdGF0dXNDb2RlKS50b0JlKDIwMSk7XG4gICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgIFxuICAgIC8vIFZlcmlmeSBzdWNjZXNzIHJlc3BvbnNlIHN0cnVjdHVyZVxuICAgIGV4cGVjdChib2R5LnN1Y2Nlc3MpLnRvQmUodHJ1ZSk7XG4gICAgZXhwZWN0KGJvZHkuZGF0YSkudG9CZURlZmluZWQoKTtcbiAgICBcbiAgICBjb25zdCBhcHBvaW50bWVudCA9IGJvZHkuZGF0YTtcbiAgICBcbiAgICAvLyBSZXF1aXJlbWVudCAxOiBWZXJpZnkgc25ha2VfY2FzZSBmaWVsZCBuYW1lc1xuICAgIGV4cGVjdChhcHBvaW50bWVudC5hcHBvaW50bWVudF9pZCkudG9CZSgnMTAwJyk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdF9pZCkudG9CZSgnMScpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnRfaWQpLnRvQmUoJzEwJyk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LnNlc3Npb25fdGltZSkudG9CZURlZmluZWQoKTtcbiAgICBleHBlY3QodHlwZW9mIGFwcG9pbnRtZW50LnNlc3Npb25fdGltZSkudG9CZSgnc3RyaW5nJyk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LnZpZGVvX3Nlc3Npb25fbmFtZSkudG9CZSgncm9vbV9hYmMxMjMnKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY3JlYXRlZF9hdCkudG9CZURlZmluZWQoKTtcbiAgICBleHBlY3QodHlwZW9mIGFwcG9pbnRtZW50LmNyZWF0ZWRfYXQpLnRvQmUoJ3N0cmluZycpO1xuICAgIFxuICAgIC8vIFJlcXVpcmVtZW50IDI6IFZlcmlmeSBkdXJhdGlvbiBjYWxjdWxhdGlvblxuICAgIGV4cGVjdChhcHBvaW50bWVudC5kdXJhdGlvbikudG9CZSg2MCk7XG4gICAgZXhwZWN0KHR5cGVvZiBhcHBvaW50bWVudC5kdXJhdGlvbikudG9CZSgnbnVtYmVyJyk7XG4gICAgZXhwZWN0KE51bWJlci5pc0ludGVnZXIoYXBwb2ludG1lbnQuZHVyYXRpb24pKS50b0JlKHRydWUpO1xuICAgIFxuICAgIC8vIFJlcXVpcmVtZW50IDM6IFZlcmlmeSBzZXNzaW9uX3RvcGljIG1hcHBpbmdcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuc2Vzc2lvbl90b3BpYykudG9CZSgnQW54aWV0eSBNYW5hZ2VtZW50Jyk7XG4gICAgXG4gICAgLy8gUmVxdWlyZW1lbnRzIDQgJiA1OiBWZXJpZnkgY29tcHV0ZWQgZmllbGRzIGF0IHJvb3QgbGV2ZWxcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50X25hbWUpLnRvQmUoJ0pvaG4gRG9lJyk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudF9pbWFnZV9wYXRoKS50b0JlKCdodHRwczovL2V4YW1wbGUuY29tL3Bob3Rvcy9qb2huLmpwZycpO1xuICAgIFxuICAgIC8vIFJlcXVpcmVtZW50IDY6IFZlcmlmeSBuZXN0ZWQgY2xpZW50IG9iamVjdFxuICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnQpLnRvQmVEZWZpbmVkKCk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudC5pZCkudG9CZSgnMTAnKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50Lm5hbWUpLnRvQmUoJ0pvaG4gRG9lJyk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LmNsaWVudC5nZW5kZXIpLnRvQmUoJ21hbGUnKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50LmRhdGVPZkJpcnRoKS50b0JlRGVmaW5lZCgpO1xuICAgIGV4cGVjdCh0eXBlb2YgYXBwb2ludG1lbnQuY2xpZW50LmRhdGVPZkJpcnRoKS50b0JlKCdzdHJpbmcnKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY2xpZW50LnByb2ZpbGVQaG90bykudG9CZSgnaHR0cHM6Ly9leGFtcGxlLmNvbS9waG90b3Mvam9obi5qcGcnKTtcbiAgICBcbiAgICAvLyBSZXF1aXJlbWVudCA3OiBWZXJpZnkgbmVzdGVkIHRoZXJhcGlzdCBvYmplY3RcbiAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0KS50b0JlRGVmaW5lZCgpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QuaWQpLnRvQmUoJzEnKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0Lm5hbWUpLnRvQmUoJ0RyLiBTYXJhaCBTbWl0aCcpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QudGl0bGUpLnRvQmUoJ0NsaW5pY2FsIFBzeWNob2xvZ2lzdCcpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QubG9jYXRpb24pLnRvQmUoJ05ldyBZb3JrLCBOWScpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QucHJvZmlsZVBob3RvKS50b0JlKCdodHRwczovL2V4YW1wbGUuY29tL3Bob3Rvcy9zYXJhaC5qcGcnKTtcbiAgICBcbiAgICAvLyBSZXF1aXJlbWVudCAxMDogVmVyaWZ5IHByZXNlcnZlZCBmaWVsZHNcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuc3RhdHVzKS50b0JlKCdzY2hlZHVsZWQnKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQubm90ZXMpLnRvQmUoJ1Rlc3QgYXBwb2ludG1lbnQgZm9yIGVucmljaGVkIGZvcm1hdCcpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50eXBlKS50b0JlKCdpbmRpdmlkdWFsJyk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LnNlc3Npb25fZmVlcykudG9CZSgxNTAuMDApO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50b3RhbF9mZWVzKS50b0JlKDE2NS4wMCk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LmNhbmNlbGxlZF9hdCkudG9CZU51bGwoKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY2FuY2VsbGVkX2J5KS50b0JlTnVsbCgpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC5jYW5jZWxsYXRpb25fcmVhc29uKS50b0JlKCcnKTtcbiAgICBcbiAgICAvLyBSZXF1aXJlbWVudCAxMTogVmVyaWZ5IGFsbCByZXF1aXJlZCByb290LWxldmVsIGZpZWxkcyBleGlzdFxuICAgIGNvbnN0IHJlcXVpcmVkRmllbGRzID0gW1xuICAgICAgJ2FwcG9pbnRtZW50X2lkJywgJ3RoZXJhcGlzdF9pZCcsICdjbGllbnRfaWQnLCAnc2Vzc2lvbl90aW1lJyxcbiAgICAgICdkdXJhdGlvbicsICdzdGF0dXMnLCAnc2Vzc2lvbl90b3BpYycsICdjbGllbnRfbmFtZScsICdjbGllbnRfaW1hZ2VfcGF0aCcsXG4gICAgICAnbm90ZXMnLCAndmlkZW9fc2Vzc2lvbl9uYW1lJywgJ2NyZWF0ZWRfYXQnXG4gICAgXTtcbiAgICBcbiAgICByZXF1aXJlZEZpZWxkcy5mb3JFYWNoKGZpZWxkID0+IHtcbiAgICAgIGV4cGVjdChhcHBvaW50bWVudCkudG9IYXZlUHJvcGVydHkoZmllbGQpO1xuICAgIH0pO1xuICAgIFxuICAgIC8vIFZlcmlmeSBubyBjYW1lbENhc2UgZmllbGRzIGFyZSBwcmVzZW50IChzaG91bGQgYmUgdHJhbnNmb3JtZWQgdG8gc25ha2VfY2FzZSlcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuYXBwb2ludG1lbnRJZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3RJZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC5jbGllbnRJZCkudG9CZVVuZGVmaW5lZCgpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC5zdGFydFRpbWUpLnRvQmVVbmRlZmluZWQoKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQudmlkZW9Sb29tSWQpLnRvQmVVbmRlZmluZWQoKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQuY3JlYXRlZEF0KS50b0JlVW5kZWZpbmVkKCk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LmNvbnN1bHRpbmdSZWFzb24pLnRvQmVVbmRlZmluZWQoKTtcbiAgfSk7XG5cbiAgaXQoJ3Nob3VsZCBjYWxjdWxhdGUgZHVyYXRpb24gY29ycmVjdGx5IGZvciAzMC1taW51dGUgYXBwb2ludG1lbnRzJywgYXN5bmMgKCkgPT4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IG5ldyBEYXRlKCk7XG4gICAgc3RhcnRUaW1lLnNldERhdGUoc3RhcnRUaW1lLmdldERhdGUoKSArIDEpOyAvLyBUb21vcnJvd1xuICAgIHN0YXJ0VGltZS5zZXRIb3Vycyg5LCAwLCAwLCAwKTtcbiAgICBcbiAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgICBlbmRUaW1lLnNldE1pbnV0ZXMoMzApO1xuXG4gICAgY29uc3QgbW9ja0FwcG9pbnRtZW50ID0ge1xuICAgICAgaWQ6IDEwMSxcbiAgICAgIHRoZXJhcGlzdElkOiAxLFxuICAgICAgY2xpZW50SWQ6IDEwLFxuICAgICAgc3RhcnRUaW1lLFxuICAgICAgZW5kVGltZSxcbiAgICAgIHR5cGU6ICdpbmRpdmlkdWFsJyxcbiAgICAgIHN0YXR1czogJ3NjaGVkdWxlZCcsXG4gICAgICBjb25zdWx0aW5nUmVhc29uOiBudWxsLFxuICAgICAgbm90ZXM6ICcnLFxuICAgICAgdmlkZW9Sb29tSWQ6ICcnLFxuICAgICAgY3JlYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgdXBkYXRlZEF0OiBuZXcgRGF0ZSgpLFxuICAgICAgY2FuY2VsbGVkQXQ6IG51bGwsXG4gICAgICBjYW5jZWxsZWRCeTogbnVsbCxcbiAgICAgIGNhbmNlbGxhdGlvblJlYXNvbjogJycsXG4gICAgICBzZXNzaW9uRmVlczogbnVsbCxcbiAgICAgIHRvdGFsRmVlczogbnVsbCxcbiAgICAgIGNsaWVudDoge1xuICAgICAgICBpZDogMTAsXG4gICAgICAgIGZpcnN0TmFtZTogJ0pvaG4nLFxuICAgICAgICBsYXN0TmFtZTogJ0RvZScsXG4gICAgICAgIGdlbmRlcjogJ21hbGUnLFxuICAgICAgICBkYXRlT2ZCaXJ0aDogbmV3IERhdGUoJzE5OTAtMDEtMDEnKSxcbiAgICAgICAgcHJvZmlsZVBob3RvOiBudWxsLFxuICAgICAgfSxcbiAgICAgIHRoZXJhcGlzdDoge1xuICAgICAgICBpZDogMSxcbiAgICAgICAgZmlyc3ROYW1lOiAnRHIuIFNhcmFoJyxcbiAgICAgICAgbGFzdE5hbWU6ICdTbWl0aCcsXG4gICAgICAgIHByb2ZpbGVQaG90bzogbnVsbCxcbiAgICAgICAgdGhlcmFwaXN0UHJvZmlsZTogbnVsbCxcbiAgICAgIH0sXG4gICAgfTtcblxuICAgIG1vY2tQcmlzbWEuYXBwb2ludG1lbnQuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tBcHBvaW50bWVudCk7XG5cbiAgICBjb25zdCBhcHBvaW50bWVudERhdGEgPSB7XG4gICAgICBjbGllbnRJZDogJzEwJyxcbiAgICAgIHRoZXJhcGlzdElkOiAnMScsXG4gICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgZW5kVGltZTogZW5kVGltZS50b0lTT1N0cmluZygpLFxuICAgICAgdHlwZTogJ2luZGl2aWR1YWwnXG4gICAgfTtcblxuICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzJywgJ1BPU1QnLCBhcHBvaW50bWVudERhdGEpO1xuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgXG4gICAgZXhwZWN0KHJlc3VsdC5zdGF0dXNDb2RlKS50b0JlKDIwMSk7XG4gICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgIGNvbnN0IGFwcG9pbnRtZW50ID0gYm9keS5kYXRhO1xuICAgIFxuICAgIC8vIFJlcXVpcmVtZW50IDI6IFZlcmlmeSBkdXJhdGlvbiBpcyBjYWxjdWxhdGVkIGNvcnJlY3RseSBmb3IgMzAgbWludXRlc1xuICAgIGV4cGVjdChhcHBvaW50bWVudC5kdXJhdGlvbikudG9CZSgzMCk7XG4gICAgZXhwZWN0KE51bWJlci5pc0ludGVnZXIoYXBwb2ludG1lbnQuZHVyYXRpb24pKS50b0JlKHRydWUpO1xuICB9KTtcblxuICBpdCgnc2hvdWxkIGhhbmRsZSBudWxsIHRoZXJhcGlzdCBwcm9maWxlIGdyYWNlZnVsbHknLCBhc3luYyAoKSA9PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gbmV3IERhdGUoKTtcbiAgICBzdGFydFRpbWUuc2V0RGF0ZShzdGFydFRpbWUuZ2V0RGF0ZSgpICsgMSk7IC8vIFRvbW9ycm93XG4gICAgc3RhcnRUaW1lLnNldEhvdXJzKDEwLCAwLCAwLCAwKTtcbiAgICBcbiAgICBjb25zdCBlbmRUaW1lID0gbmV3IERhdGUoc3RhcnRUaW1lKTtcbiAgICBlbmRUaW1lLnNldEhvdXJzKDExLCAwLCAwLCAwKTtcblxuICAgIGNvbnN0IG1vY2tBcHBvaW50bWVudCA9IHtcbiAgICAgIGlkOiAxMDIsXG4gICAgICB0aGVyYXBpc3RJZDogMSxcbiAgICAgIGNsaWVudElkOiAxMCxcbiAgICAgIHN0YXJ0VGltZSxcbiAgICAgIGVuZFRpbWUsXG4gICAgICB0eXBlOiAnaW5kaXZpZHVhbCcsXG4gICAgICBzdGF0dXM6ICdzY2hlZHVsZWQnLFxuICAgICAgY29uc3VsdGluZ1JlYXNvbjogbnVsbCxcbiAgICAgIG5vdGVzOiAnJyxcbiAgICAgIHZpZGVvUm9vbUlkOiAnJyxcbiAgICAgIGNyZWF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgIHVwZGF0ZWRBdDogbmV3IERhdGUoKSxcbiAgICAgIGNhbmNlbGxlZEF0OiBudWxsLFxuICAgICAgY2FuY2VsbGVkQnk6IG51bGwsXG4gICAgICBjYW5jZWxsYXRpb25SZWFzb246ICcnLFxuICAgICAgc2Vzc2lvbkZlZXM6IG51bGwsXG4gICAgICB0b3RhbEZlZXM6IG51bGwsXG4gICAgICBjbGllbnQ6IHtcbiAgICAgICAgaWQ6IDEwLFxuICAgICAgICBmaXJzdE5hbWU6ICdKb2huJyxcbiAgICAgICAgbGFzdE5hbWU6ICdEb2UnLFxuICAgICAgICBnZW5kZXI6ICdtYWxlJyxcbiAgICAgICAgZGF0ZU9mQmlydGg6IG5ldyBEYXRlKCcxOTkwLTAxLTAxJyksXG4gICAgICAgIHByb2ZpbGVQaG90bzogbnVsbCxcbiAgICAgIH0sXG4gICAgICB0aGVyYXBpc3Q6IHtcbiAgICAgICAgaWQ6IDEsXG4gICAgICAgIGZpcnN0TmFtZTogJ0RyLiBTYXJhaCcsXG4gICAgICAgIGxhc3ROYW1lOiAnU21pdGgnLFxuICAgICAgICBwcm9maWxlUGhvdG86IG51bGwsXG4gICAgICAgIHRoZXJhcGlzdFByb2ZpbGU6IG51bGwsIC8vIE5vIHByb2ZpbGVcbiAgICAgIH0sXG4gICAgfTtcblxuICAgIG1vY2tQcmlzbWEuYXBwb2ludG1lbnQuY3JlYXRlLm1vY2tSZXNvbHZlZFZhbHVlKG1vY2tBcHBvaW50bWVudCk7XG5cbiAgICBjb25zdCBhcHBvaW50bWVudERhdGEgPSB7XG4gICAgICBjbGllbnRJZDogJzEwJyxcbiAgICAgIHRoZXJhcGlzdElkOiAnMScsXG4gICAgICBzdGFydFRpbWU6IHN0YXJ0VGltZS50b0lTT1N0cmluZygpLFxuICAgICAgZW5kVGltZTogZW5kVGltZS50b0lTT1N0cmluZygpLFxuICAgICAgdHlwZTogJ2luZGl2aWR1YWwnXG4gICAgfTtcblxuICAgIGNvbnN0IGV2ZW50ID0gbW9ja0V2ZW50KCcvYXBwb2ludG1lbnRzJywgJ1BPU1QnLCBhcHBvaW50bWVudERhdGEpO1xuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGhhbmRsZXIoZXZlbnQsIG1vY2tDb250ZXh0KSBhcyBhbnk7XG4gICAgXG4gICAgZXhwZWN0KHJlc3VsdC5zdGF0dXNDb2RlKS50b0JlKDIwMSk7XG4gICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UocmVzdWx0LmJvZHkpO1xuICAgIGNvbnN0IGFwcG9pbnRtZW50ID0gYm9keS5kYXRhO1xuICAgIFxuICAgIC8vIFJlcXVpcmVtZW50IDcuNzogVmVyaWZ5IG51bGwgdGhlcmFwaXN0IHByb2ZpbGUgaGFuZGxpbmdcbiAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0KS50b0JlRGVmaW5lZCgpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QudGl0bGUpLnRvQmVOdWxsKCk7XG4gICAgZXhwZWN0KGFwcG9pbnRtZW50LnRoZXJhcGlzdC5sb2NhdGlvbikudG9CZU51bGwoKTtcbiAgICBleHBlY3QoYXBwb2ludG1lbnQudGhlcmFwaXN0Lm5hbWUpLnRvQmUoJ0RyLiBTYXJhaCBTbWl0aCcpO1xuICAgIGV4cGVjdChhcHBvaW50bWVudC50aGVyYXBpc3QuaWQpLnRvQmUoJzEnKTtcbiAgfSk7XG59KTtcbiJdfQ==