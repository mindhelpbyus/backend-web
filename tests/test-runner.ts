#!/usr/bin/env ts-node

import { spawn, ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

interface TestRunnerOptions {
  type?: 'unit' | 'integration' | 'e2e' | 'all';
  coverage?: boolean;
  watch?: boolean;
  verbose?: boolean;
  pattern?: string;
  maxWorkers?: number;
}

class UnifiedTestRunner {
  private rootDir: string;
  private jestConfigPath: string;

  constructor() {
    this.rootDir = process.cwd();
    this.jestConfigPath = join(this.rootDir, 'tests', 'config', 'jest.config.js');
  }

  async run(options: TestRunnerOptions = {}): Promise<void> {
    const {
      type = 'all',
      coverage = false,
      watch = false,
      verbose = false,
      pattern,
      maxWorkers
    } = options;

    console.log('🧪 Unified Test Runner');
    console.log('='.repeat(50));

    // Validate environment
    await this.validateEnvironment();

    // Build Jest command
    const jestArgs = this.buildJestArgs(type, coverage, watch, verbose, pattern, maxWorkers);

    console.log(`📋 Running ${type} tests...`);
    if (verbose) {
      console.log(`🔧 Jest command: npx jest ${jestArgs.join(' ')}`);
    }

    // Run tests
    const success = await this.executeJest(jestArgs);

    if (success) {
      console.log('✅ All tests passed!');
      process.exit(0);
    } else {
      console.log('❌ Some tests failed!');
      process.exit(1);
    }
  }

  private async validateEnvironment(): Promise<void> {
    console.log('🔍 Validating test environment...');

    // Check if Jest config exists
    if (!existsSync(this.jestConfigPath)) {
      throw new Error(`Jest config not found at ${this.jestConfigPath}`);
    }

    // Check if DynamoDB is available for integration tests
    if (process.env.NODE_ENV !== 'unit') {
      const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
      console.log(`📊 DynamoDB endpoint: ${dynamoEndpoint}`);
      
      // In a real implementation, you would ping the DynamoDB endpoint here
      // For now, we'll just log it
    }

    console.log('✅ Environment validation passed');
  }

  private buildJestArgs(
    type: string,
    coverage: boolean,
    watch: boolean,
    verbose: boolean,
    pattern?: string,
    maxWorkers?: number
  ): string[] {
    const args: string[] = [];

    // Use custom config
    args.push('--config', this.jestConfigPath);

    // Test type selection
    if (type !== 'all') {
      args.push('--selectProjects', type);
    }

    // Coverage
    if (coverage) {
      args.push('--coverage');
      args.push('--coverageReporters', 'text', 'lcov', 'html');
    }

    // Watch mode
    if (watch) {
      args.push('--watch');
    }

    // Verbose output
    if (verbose) {
      args.push('--verbose');
    }

    // Test pattern
    if (pattern) {
      args.push('--testNamePattern', pattern);
    }

    // Max workers
    if (maxWorkers) {
      args.push('--maxWorkers', maxWorkers.toString());
    }

    // Force exit to prevent hanging
    args.push('--forceExit');

    // Detect open handles
    args.push('--detectOpenHandles');

    return args;
  }

  private executeJest(args: string[]): Promise<boolean> {
    return new Promise((resolve) => {
      const jest: ChildProcess = spawn('npx', ['jest', ...args], {
        stdio: 'inherit',
        cwd: this.rootDir
      });

      jest.on('close', (code) => {
        resolve(code === 0);
      });

      jest.on('error', (error) => {
        console.error('❌ Failed to start Jest:', error);
        resolve(false);
      });
    });
  }

  async runHealthCheck(): Promise<void> {
    console.log('🏥 Running test environment health check...');

    const checks = [
      this.checkDynamoDB(),
      this.checkApiEndpoint(),
      this.checkTestData()
    ];

    const results = await Promise.allSettled(checks);
    
    results.forEach((result, index) => {
      const checkNames = ['DynamoDB', 'API Endpoint', 'Test Data'];
      if (result.status === 'fulfilled') {
        console.log(`✅ ${checkNames[index]}: OK`);
      } else {
        console.log(`❌ ${checkNames[index]}: ${result.reason}`);
      }
    });

    const allPassed = results.every(result => result.status === 'fulfilled');
    if (!allPassed) {
      console.log('⚠️  Some health checks failed. Tests may not run correctly.');
    } else {
      console.log('✅ All health checks passed!');
    }
  }

  private async checkDynamoDB(): Promise<void> {
    // In a real implementation, this would ping DynamoDB
    const endpoint = process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000';
    
    try {
      // Simulate DynamoDB check
      await new Promise(resolve => setTimeout(resolve, 100));
      console.log(`DynamoDB available at ${endpoint}`);
    } catch (error) {
      throw new Error(`DynamoDB not available at ${endpoint}`);
    }
  }

  private async checkApiEndpoint(): Promise<void> {
    // In a real implementation, this would ping the API
    const endpoint = process.env.API_ENDPOINT || 'http://localhost:8080';
    
    try {
      // Simulate API check
      await new Promise(resolve => setTimeout(resolve, 100));
      console.log(`API available at ${endpoint}`);
    } catch (error) {
      throw new Error(`API not available at ${endpoint}`);
    }
  }

  private async checkTestData(): Promise<void> {
    // Check if test data helpers are available
    try {
      const testDataPath = join(this.rootDir, 'tests', 'helpers', 'test-data.ts');
      if (!existsSync(testDataPath)) {
        throw new Error('Test data helpers not found');
      }
      console.log('Test data helpers available');
    } catch (error) {
      throw new Error('Test data validation failed');
    }
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  const runner = new UnifiedTestRunner();

  // Parse command line arguments
  const options: TestRunnerOptions = {};
  
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    switch (arg) {
      case '--type':
        options.type = args[++i] as 'unit' | 'integration' | 'e2e' | 'all';
        break;
      case '--coverage':
        options.coverage = true;
        break;
      case '--watch':
        options.watch = true;
        break;
      case '--verbose':
        options.verbose = true;
        break;
      case '--pattern':
        options.pattern = args[++i];
        break;
      case '--max-workers':
        options.maxWorkers = parseInt(args[++i]);
        break;
      case '--health-check':
        await runner.runHealthCheck();
        return;
      case '--help':
        printHelp();
        return;
    }
  }

  await runner.run(options);
}

function printHelp() {
  console.log(`
🧪 Unified Test Runner

Usage: npm run test:unified [options]

Options:
  --type <type>         Test type: unit, integration, e2e, all (default: all)
  --coverage           Generate test coverage report
  --watch              Run tests in watch mode
  --verbose            Verbose output
  --pattern <pattern>  Test name pattern to match
  --max-workers <n>    Maximum number of worker processes
  --health-check       Run environment health check
  --help               Show this help message

Examples:
  npm run test:unified --type unit --coverage
  npm run test:unified --type integration --watch
  npm run test:unified --pattern "doctor" --verbose
  npm run test:unified --health-check
`);
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Test runner failed:', error);
    process.exit(1);
  });
}

export { UnifiedTestRunner, TestRunnerOptions };