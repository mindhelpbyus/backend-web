// Jest setup file for clients Lambda tests
// This file runs before all tests

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.AWS_REGION = 'us-east-1';
process.env.JWT_SECRET = 'test-secret';
