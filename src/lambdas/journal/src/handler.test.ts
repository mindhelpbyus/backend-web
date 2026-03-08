/**
 * Tests for Journal Lambda Handler Authentication & Authorization
 */

import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { handler } from './handler';
import { PrismaClient } from '@prisma/client';

// Mock Prisma Client
jest.mock('@prisma/client', () => {
  const mockPrismaClient = {
    journalEntry: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $disconnect: jest.fn(),
  };
  return {
    PrismaClient: jest.fn(() => mockPrismaClient),
  };
});

describe('Journal Handler - Authentication & Authorization', () => {
  let mockPrisma: any;

  beforeEach(() => {
    // Get the mocked Prisma instance
    mockPrisma = new PrismaClient();
    jest.clearAllMocks();
  });

  const createMockEvent = (
    path: string,
    method: string,
    body?: any,
    queryParams?: Record<string, string>,
    authenticatedUserId?: number
  ): APIGatewayProxyEventV2 => {
    const event: any = {
      rawPath: path,
      requestContext: {
        http: {
          method,
          path,
        },
      },
      body: body ? JSON.stringify(body) : undefined,
      queryStringParameters: queryParams,
    };

    // Add authenticated user context if provided
    if (authenticatedUserId !== undefined) {
      event.requestContext.authorizer = {
        userId: authenticatedUserId.toString(),
      };
    }

    return event;
  };

  describe('Local Development Mode (No Authentication)', () => {
    it('should allow POST /journal/entries without authentication in dev mode', async () => {
      const mockEntry = {
        id: 1,
        userId: 1,
        content: 'Test entry',
        mood: 'Happy',
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.journalEntry.create.mockResolvedValue(mockEntry);

      const event = createMockEvent('/journal/entries', 'POST', {
        userId: 1,
        content: 'Test entry',
        mood: 'Happy',
      });

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(201);
      expect(mockPrisma.journalEntry.create).toHaveBeenCalled();
    });

    it('should allow GET /journal/entries without authentication in dev mode', async () => {
      mockPrisma.journalEntry.findMany.mockResolvedValue([]);

      const event = createMockEvent('/journal/entries', 'GET', undefined, { userId: '1' });

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(200);
      expect(mockPrisma.journalEntry.findMany).toHaveBeenCalled();
    });

    it('should return 401 when REQUIRE_AUTH is enabled and no authentication provided', async () => {
      // Set REQUIRE_AUTH environment variable
      const originalRequireAuth = process.env.REQUIRE_AUTH;
      process.env.REQUIRE_AUTH = 'true';

      const event = createMockEvent('/journal/entries', 'POST', {
        userId: 1,
        content: 'Test entry',
        mood: 'Happy',
      });

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(401);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Authentication error');
      expect(body.message).toContain('Authentication is required');
      expect(mockPrisma.journalEntry.create).not.toHaveBeenCalled();

      // Restore original value
      if (originalRequireAuth !== undefined) {
        process.env.REQUIRE_AUTH = originalRequireAuth;
      } else {
        delete process.env.REQUIRE_AUTH;
      }
    });
  });

  describe('Authorization Checks (With Authentication)', () => {
    it('should allow user to create their own journal entry', async () => {
      const mockEntry = {
        id: 1,
        userId: 1,
        content: 'Test entry',
        mood: 'Happy',
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.journalEntry.create.mockResolvedValue(mockEntry);

      const event = createMockEvent(
        '/journal/entries',
        'POST',
        {
          userId: 1,
          content: 'Test entry',
          mood: 'Happy',
        },
        undefined,
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(201);
      expect(mockPrisma.journalEntry.create).toHaveBeenCalled();
    });

    it('should return 403 when user tries to create entry for another user', async () => {
      const event = createMockEvent(
        '/journal/entries',
        'POST',
        {
          userId: 2, // trying to create for user 2
          content: 'Test entry',
          mood: 'Happy',
        },
        undefined,
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Authorization error');
      expect(mockPrisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('should return 403 when user tries to access another user\'s entries', async () => {
      const event = createMockEvent(
        '/journal/entries',
        'GET',
        undefined,
        { userId: '2' }, // trying to access user 2's entries
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Authorization error');
      expect(mockPrisma.journalEntry.findMany).not.toHaveBeenCalled();
    });

    it('should return 403 when user tries to update another user\'s entry', async () => {
      const mockEntry = {
        id: 1,
        userId: 2, // entry belongs to user 2
        content: 'Original content',
        mood: 'Happy',
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.journalEntry.findUnique.mockResolvedValue(mockEntry);

      const event = createMockEvent(
        '/journal/entries/1',
        'PUT',
        {
          content: 'Updated content',
        },
        undefined,
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Authorization error');
      expect(mockPrisma.journalEntry.update).not.toHaveBeenCalled();
    });

    it('should return 403 when user tries to delete another user\'s entry', async () => {
      const mockEntry = {
        id: 1,
        userId: 2, // entry belongs to user 2
        content: 'Original content',
        mood: 'Happy',
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.journalEntry.findUnique.mockResolvedValue(mockEntry);

      const event = createMockEvent(
        '/journal/entries/1',
        'DELETE',
        undefined,
        undefined,
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Authorization error');
      expect(mockPrisma.journalEntry.delete).not.toHaveBeenCalled();
    });

    it('should return 403 when user tries to access another user\'s tags', async () => {
      const event = createMockEvent(
        '/journal/tags',
        'GET',
        undefined,
        { userId: '2' }, // trying to access user 2's tags
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(403);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Authorization error');
      expect(mockPrisma.journalEntry.findMany).not.toHaveBeenCalled();
    });

    it('should allow user to access their own entry', async () => {
      const mockEntry = {
        id: 1,
        userId: 1, // entry belongs to user 1
        content: 'Test content',
        mood: 'Happy',
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.journalEntry.findUnique.mockResolvedValue(mockEntry);

      const event = createMockEvent(
        '/journal/entries/1',
        'GET',
        undefined,
        undefined,
        1 // authenticated as user 1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.success).toBe(true);
      expect(body.data.id).toBe(1);
    });
  });

  describe('UserId Validation', () => {
    it('should return 400 for invalid userId in POST request', async () => {
      const event = createMockEvent(
        '/journal/entries',
        'POST',
        {
          userId: 'invalid',
          content: 'Test entry',
          mood: 'Happy',
        },
        undefined,
        1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Validation error');
      expect(body.message).toContain('userId must be a valid number');
    });

    it('should return 400 for invalid userId in GET request', async () => {
      const event = createMockEvent(
        '/journal/entries',
        'GET',
        undefined,
        { userId: 'invalid' },
        1
      );

      const result = await handler(event) as any;

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error).toBe('Validation error');
      expect(body.message).toContain('userId must be a valid number');
    });
  });
});
