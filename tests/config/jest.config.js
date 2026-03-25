const path = require('path');

const rootDir = path.resolve(__dirname, '../..');

// Resolve ts-jest explicitly from root to avoid subdirectory resolution issues
const tsJest = require.resolve('ts-jest', { paths: [rootDir] });

const tsTransform = { ['^.+\\.tsx?$']: tsJest };

const ignorePatterns = [
  `${rootDir}/infrastructure/cdk.out`,
  `${rootDir}/cdk/cdk.out`,
  `${rootDir}/cdk/cdk.out.local`,
  `${rootDir}/src/lambdas/.*/node_modules`,
  `${rootDir}/src/lambdas/.*/dist`,
];

const commonProjectConfig = {
  testEnvironment: 'node',
  rootDir,
  transform: tsTransform,
  setupFilesAfterEnv: [`${rootDir}/tests/config/setup.ts`],
  moduleNameMapper: {
    '^@/(.*)$': `${rootDir}/src/$1`,
    '^@tests/(.*)$': `${rootDir}/tests/$1`,
    '^@prisma/client$': `${rootDir}/node_modules/@prisma/client`,
  },
  modulePathIgnorePatterns: ignorePatterns,
  testPathIgnorePatterns: [...ignorePatterns, '/node_modules/'],
};

module.exports = {
  // testTimeout is a root-level jest config key
  testTimeout: 30000,
  testEnvironment: 'node',
  rootDir,
  roots: [`${rootDir}/tests`],
  testMatch: [`${rootDir}/tests/**/*.test.ts`],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/node_modules/**',
    '!src/**/dist/**',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  setupFilesAfterEnv: [`${rootDir}/tests/config/setup.ts`],
  transform: tsTransform,
  moduleNameMapper: {
    '^@/(.*)$': `${rootDir}/src/$1`,
    '^@tests/(.*)$': `${rootDir}/tests/$1`,
    '^@prisma/client$': `${rootDir}/node_modules/@prisma/client`,
  },
  modulePathIgnorePatterns: ignorePatterns,
  projects: [
    {
      displayName: 'unit',
      ...commonProjectConfig,
      testMatch: [`${rootDir}/tests/unit/**/*.test.ts`],
    },
    {
      displayName: 'integration',
      ...commonProjectConfig,
      testMatch: [`${rootDir}/tests/integration/**/*.test.ts`],
    },
    {
      displayName: 'e2e',
      ...commonProjectConfig,
      testMatch: [`${rootDir}/tests/e2e/**/*.test.ts`],
    },
  ],
};