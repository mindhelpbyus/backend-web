import { handler } from '../../src/handler';
import { APIGatewayProxyEventV2, Context } from 'aws-lambda';

describe('Appointments Integration Tests', () => {
  const mockContext: Context = {
    callbackWaitsForEmptyEventLoop: false,
    functionName: 'test-function',
    functionVersion: '1',
    invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456789012:function:test-function',
    memoryLimitInMB: '128',
    awsRequestId: 'test-request-id',
    logGroupName: '/aws/lambda/test-function',
    logStreamName: '2024/01/01/[$LATEST]test',
    getRemainingTimeInMillis: () => 30000,
    done: () => {},
    fail: () => {},
    succeed: () => {},
  };

  const mockEvent = (
    path: string,
    method: string,
    body?: any,
    queryStringParameters?: Record<string, string>
  ): APIGatewayProxyEventV2 => ({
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.appointments).toBeDefined();
      expect(Array.isArray(body.appointments)).toBe(true);
    });

    it('should filter appointments by status', async () => {
      const event = mockEvent('/appointments', 'GET', undefined, {
        status: 'scheduled'
      });
      const result = await handler(event, mockContext) as any;
      
      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.appointments).toBeDefined();
      expect(Array.isArray(body.appointments)).toBe(true);
    });

    it('should filter appointments by multiple statuses', async () => {
      const event = mockEvent('/appointments', 'GET', undefined, {
        status: 'scheduled,confirmed'
      });
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const result = await handler(event, mockContext) as any;
      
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
      const createResult = await handler(createEvent, mockContext) as any;
      
      expect(createResult.statusCode).toBe(201);
      const createBody = JSON.parse(createResult.body);
      const appointmentId = createBody.data.appointment_id;
      
      // Cancel the appointment
      const cancelBody = {
        cancellationReason: 'Testing cancel endpoint enriched format'
      };
      
      const cancelEvent = mockEvent(
        `/appointments/${appointmentId}/cancel`,
        'DELETE',
        cancelBody,
        { clientId: '1' }
      );
      const cancelResult = await handler(cancelEvent, mockContext) as any;
      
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
    let appointmentId: string;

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
      const createResult = await handler(createEvent, mockContext) as any;
      
      expect(createResult.statusCode).toBe(201);
      const createBody = JSON.parse(createResult.body);
      appointmentId = createBody.appointmentId;
      expect(appointmentId).toBeDefined();

      // Retrieve appointment
      const getEvent = mockEvent(`/appointments/${appointmentId}`, 'GET');
      const getResult = await handler(getEvent, mockContext) as any;
      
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
      const updateResult = await handler(updateEvent, mockContext) as any;
      
      expect(updateResult.statusCode).toBe(200);
      const updateBody = JSON.parse(updateResult.body);
      expect(updateBody.message).toBe('Appointment updated successfully');

      // Cancel appointment
      const cancelEvent = mockEvent(`/appointments/${appointmentId}`, 'DELETE', undefined, {
        clientId: 'client-lifecycle-test'
      });
      const cancelResult = await handler(cancelEvent, mockContext) as any;
      
      expect(cancelResult.statusCode).toBe(200);
      const cancelBody = JSON.parse(cancelResult.body);
      expect(cancelBody.message).toBe('Appointment cancelled successfully');

      // Verify appointment is cancelled
      const verifyEvent = mockEvent(`/appointments/${appointmentId}`, 'GET');
      const verifyResult = await handler(verifyEvent, mockContext) as any;
      
      expect(verifyResult.statusCode).toBe(200);
      const verifiedAppointment = JSON.parse(verifyResult.body);
      expect(verifiedAppointment.appointmentStatus).toBe('cancelled');
      expect(verifiedAppointment.cancelledBy).toBe('client-lifecycle-test');
      expect(verifiedAppointment.cancelledAt).toBeDefined();
    });
  });
});
