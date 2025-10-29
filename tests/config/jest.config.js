const path = require('path');

module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: path.resolve(__dirname, '../..'),
  roots: ['<rootDir>/tests'],
  testMatch: [
    '<rootDir>/tests/**/*.test.ts'
  ],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/node_modules/**',
    '!src/**/dist/**'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  setupFilesAfterEnv: ['<rootDir>/tests/config/setup.ts'],
  testTimeout: 30000,
  transform: {
    '^.+\\.tsx?$': 'ts-jest'
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@tests/(.*)$': '<rootDir>/tests/$1'
  },
  modulePathIgnorePatterns: [
    '<rootDir>/cdk/cdk.out',
    '<rootDir>/cdk/cdk.out.local',
    '<rootDir>/src/lambdas/.*/node_modules',
    '<rootDir>/src/lambdas/.*/dist'
  ],
  projects: [
    {
      displayName: 'unit',
      preset: 'ts-jest',
      testEnvironment: 'node',
      rootDir: path.resolve(__dirname, '../..'),
      testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
      setupFilesAfterEnv: ['<rootDir>/tests/config/setup.ts'],
      testTimeout: 10000,
      transform: {
        '^.+\\.tsx?$': 'ts-jest'
      },
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        '^@tests/(.*)$': '<rootDir>/tests/$1'
      },
      modulePathIgnorePatterns: [
        '<rootDir>/cdk/cdk.out',
        '<rootDir>/cdk/cdk.out.local',
        '<rootDir>/src/lambdas/.*/node_modules',
        '<rootDir>/src/lambdas/.*/dist'
      ]
    },
    {
      displayName: 'integration',
      preset: 'ts-jest',
      testEnvironment: 'node',
      rootDir: path.resolve(__dirname, '../..'),
      testMatch: ['<rootDir>/tests/integration/**/*.test.ts'],
      setupFilesAfterEnv: ['<rootDir>/tests/config/setup.ts'],
      testTimeout: 30000,
      transform: {
        '^.+\\.tsx?$': 'ts-jest'
      },
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        '^@tests/(.*)$': '<rootDir>/tests/$1'
      },
      modulePathIgnorePatterns: [
        '<rootDir>/cdk/cdk.out',
        '<rootDir>/cdk/cdk.out.local',
        '<rootDir>/src/lambdas/.*/node_modules',
        '<rootDir>/src/lambdas/.*/dist'
      ]
    },
    {
      displayName: 'e2e',
      preset: 'ts-jest',
      testEnvironment: 'node',
      rootDir: path.resolve(__dirname, '../..'),
      testMatch: ['<rootDir>/tests/e2e/**/*.test.ts'],
      setupFilesAfterEnv: ['<rootDir>/tests/config/setup.ts'],
      testTimeout: 60000,
      transform: {
        '^.+\\.tsx?$': 'ts-jest'
      },
      moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        '^@tests/(.*)$': '<rootDir>/tests/$1'
      },
      modulePathIgnorePatterns: [
        '<rootDir>/cdk/cdk.out',
        '<rootDir>/cdk/cdk.out.local',
        '<rootDir>/src/lambdas/.*/node_modules',
        '<rootDir>/src/lambdas/.*/dist'
      ]
    }
  ]
};