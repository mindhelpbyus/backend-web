/**
 * Test Setup for Appointments Lambda
 * Configures Prisma and PostgreSQL for testing
 */

// Set environment variables for tests
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/bedrockhealth_test';
process.env.NODE_ENV = 'test';
process.env.AWS_REGION = 'us-east-1';

// Mock Prisma client for unit tests
jest.mock('../../../lib/prisma', () => ({
  getPrisma: jest.fn(() => ({
    appointment: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
  })),
}));

export default {};
