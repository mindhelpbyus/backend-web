import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { handler } from '../../../../src/lambdas/appointments/src/handler';
import { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { getPrisma } from '../../../../src/lib/prisma-service';

// Mock Prisma
jest.mock('../../../../src/lib/prisma-service');

const mockPrisma = {
  appointment: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
  },
  user: {
    findUnique: jest.fn(),
  },
} as any;

(getPrisma as jest.Mock).mockReturnValue(mockPrisma);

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

describe('POST /appointments - Enriched Response Format', () => {
  const mockEvent = (
    path: string,
    method: string,
    body?: any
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
      requestId: 'test-request-id',
      routeKey: `${method} ${path}`,
      stage: '$default',
      time: '12/Mar/2020:19:03:58 +0000',
      timeEpoch: 1583348638390
    },
    body: body ? JSON.stringify(body) : undefined,
    isBase64Encoded: false
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Mock no scheduling conflicts
    mockPrisma.appointment.findFirst.mockResolvedValue(null);
  });

  it('should return enriched snake_case format with nested objects (Requirement 9.5)', async () => {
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
    const result = await handler(event, mockContext) as any;
    
    expect(result.statusCode).toBe(201);
    const body = JSON.parse(result.body);
    
    // Verify success response structure
    expect(body.success).toBe(true);
    expect(body.data).toBeDefined();
    
    const appointment = body.data;
    
    // Requirement 1: Verify snake_case field names
    expect(appointment.appointment_id).toBe('100');
    expect(appointment.therapist_id).toBe('1');
    expect(appointment.client_id).toBe('10');
    expect(appointment.session_time).toBeDefined();
    expect(typeof appointment.session_time).toBe('string');
    expect(appointment.video_session_name).toBe('room_abc123');
    expect(appointment.created_at).toBeDefined();
    expect(typeof appointment.created_at).toBe('string');
    
    // Requirement 2: Verify duration calculation
    expect(appointment.duration).toBe(60);
    expect(typeof appointment.duration).toBe('number');
    expect(Number.isInteger(appointment.duration)).toBe(true);
    
    // Requirement 3: Verify session_topic mapping
    expect(appointment.session_topic).toBe('Anxiety Management');
    
    // Requirements 4 & 5: Verify computed fields at root level
    expect(appointment.client_name).toBe('John Doe');
    expect(appointment.client_image_path).toBe('https://example.com/photos/john.jpg');
    
    // Requirement 6: Verify nested client object
    expect(appointment.client).toBeDefined();
    expect(appointment.client.id).toBe('10');
    expect(appointment.client.name).toBe('John Doe');
    expect(appointment.client.gender).toBe('male');
    expect(appointment.client.dateOfBirth).toBeDefined();
    expect(typeof appointment.client.dateOfBirth).toBe('string');
    expect(appointment.client.profilePhoto).toBe('https://example.com/photos/john.jpg');
    
    // Requirement 7: Verify nested therapist object
    expect(appointment.therapist).toBeDefined();
    expect(appointment.therapist.id).toBe('1');
    expect(appointment.therapist.name).toBe('Dr. Sarah Smith');
    expect(appointment.therapist.title).toBe('Clinical Psychologist');
    expect(appointment.therapist.location).toBe('New York, NY');
    expect(appointment.therapist.profilePhoto).toBe('https://example.com/photos/sarah.jpg');
    
    // Requirement 10: Verify preserved fields
    expect(appointment.status).toBe('scheduled');
    expect(appointment.notes).toBe('Test appointment for enriched format');
    expect(appointment.type).toBe('individual');
    expect(appointment.session_fees).toBe(150.00);
    expect(appointment.total_fees).toBe(165.00);
    expect(appointment.cancelled_at).toBeNull();
    expect(appointment.cancelled_by).toBeNull();
    expect(appointment.cancellation_reason).toBe('');
    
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
    expect(appointment.consultingReason).toBeUndefined();
  });

  it('should calculate duration correctly for 30-minute appointments', async () => {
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
    const result = await handler(event, mockContext) as any;
    
    expect(result.statusCode).toBe(201);
    const body = JSON.parse(result.body);
    const appointment = body.data;
    
    // Requirement 2: Verify duration is calculated correctly for 30 minutes
    expect(appointment.duration).toBe(30);
    expect(Number.isInteger(appointment.duration)).toBe(true);
  });

  it('should handle null therapist profile gracefully', async () => {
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
    const result = await handler(event, mockContext) as any;
    
    expect(result.statusCode).toBe(201);
    const body = JSON.parse(result.body);
    const appointment = body.data;
    
    // Requirement 7.7: Verify null therapist profile handling
    expect(appointment.therapist).toBeDefined();
    expect(appointment.therapist.title).toBeNull();
    expect(appointment.therapist.location).toBeNull();
    expect(appointment.therapist.name).toBe('Dr. Sarah Smith');
    expect(appointment.therapist.id).toBe('1');
  });
});
