import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';

// Mock Prisma services
jest.mock('../../../lib/appointment-service');
jest.mock('../../../lib/appointment-business-logic-service');
jest.mock('../../../lib/data-transformation-service');
jest.mock('../../../lib/prisma');

// Import handler after mocks are set up
import { handler } from '../../src/handler';

describe('Appointments Handler', () => {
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

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /appointments', () => {
    it('should validate required fields', async () => {
      const event = mockEvent('/appointments', 'POST', {});
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.message).toBe('Validation failed');
      expect(body.errors).toContain('Client ID is required');
      expect(body.errors).toContain('Therapist ID is required');
      expect(body.errors).toContain('Start time is required');
    });

    it('should validate start time format', async () => {
      const event = mockEvent('/appointments', 'POST', {
        clientId: 'client-123',
        therapistId: 'therapist-456',
        startTime: 'invalid-date',
        endTime: new Date(Date.now() + 3600000).toISOString()
      });
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('Invalid start time format');
    });

    it('should validate start time is not in the past', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);
      
      const event = mockEvent('/appointments', 'POST', {
        clientId: 'client-123',
        therapistId: 'therapist-456',
        startTime: pastDate.toISOString(),
        endTime: new Date(Date.now() + 3600000).toISOString()
      });
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('Start time cannot be in the past');
    });

    it('should validate start time is before end time', async () => {
      const startTime = new Date(Date.now() + 3600000);
      const endTime = new Date(Date.now() + 1800000);
      
      const event = mockEvent('/appointments', 'POST', {
        clientId: 'client-123',
        therapistId: 'therapist-456',
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString()
      });
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('Start time must be before end time');
    });
  });

  describe('GET /appointments', () => {
    it('should handle CORS preflight requests', async () => {
      const event = mockEvent('/appointments', 'OPTIONS');
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(200);
      expect(result.headers['Access-Control-Allow-Origin']).toBeDefined();
    });
  });

  describe('GET /appointments/therapist', () => {
    it('should validate therapistId query parameter', async () => {
      const event = mockEvent('/appointments/therapist', 'GET', undefined, {});
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('therapistId query parameter is required');
    });
  });

  describe('GET /appointments/client', () => {
    it('should validate clientId query parameter', async () => {
      const event = mockEvent('/appointments/client', 'GET', undefined, {});
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('clientId query parameter is required');
    });
  });

  describe('PUT /appointments/:id', () => {
    it('should validate appointment status', async () => {
      const event = mockEvent('/appointments/1', 'PUT', {
        status: 'invalid-status'
      });
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('Appointment status must be one of: scheduled, confirmed, in-progress, completed, cancelled, no-show');
    });
  });

  describe('DELETE /appointments/:id', () => {
    it('should validate clientId query parameter for cancellation', async () => {
      const event = mockEvent('/appointments/1', 'DELETE', undefined, {});
      const result = await handler(event) as any;
      
      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.errors).toContain('clientId query parameter is required for cancellation');
    });
  });
});
