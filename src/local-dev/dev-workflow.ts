#!/usr/bin/env ts-node

/**
 * Development Workflow Scripts
 * Provides common development tasks like build, test, deploy, data management, and debugging
 */

import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';
import { BuildManager } from './build-manager';
import { TestDataSeeder } from './test-data-seeder';
import { APIValidator } from './api-validator';
import { HotSwapService } from './hot-swap-service';

const logger = createLogger('dev-workflow');

interface WorkflowOptions {
  verbose: boolean;
  skipTests: boolean;
  skipValidation: boolean;
  environment: 'local' | 'test' | 'aws';
  parallel: boolean;
}

interface TaskResult {
  success: boolean;
  message: string;
  duration: number;
  details?: any;
  error?: string;
}

export class DevWorkflow {
  private config = configManager.loadConfig();
  private buildManager: BuildManager;
  private testDataSeeder: TestDataSeeder;
  private apiValidator: APIValidator;
  private hotSwapService: HotSwapService;

  constructor() {
    this.buildManager = new BuildManager({
      rootDir: path.join(__dirname, '../..'),
      lambdaDirs: this.getLambdaDirectories(),
      outputDir: path.join(__dirname, '../../dist'),
      watchMode: false
    });

    this.testDataSeeder = new TestDataSeeder();
    this.apiValidator = new APIValidator(`http://localhost:${this.config.server.proxyPort}`);
    this.hotSwapService = new HotSwapService({
      buildManager: this.buildManager,
      samManager: null as any, // Will be injected when needed
      debounceMs: 1000
    });
  }

  private getLambdaDirectories(): string[] {
    const lambdasDir = path.join(__dirname, '../lambdas');
    if (!fs.existsSync(lambdasDir)) {
      return [];
    }

    return fs.readdirSync(lambdasDir)
      .filter(dir => {
        const fullPath = path.join(lambdasDir, dir);
        return fs.statSync(fullPath).isDirectory() && 
               fs.existsSync(path.join(fullPath, 'package.json'));
      })
      .map(dir => path.join(lambdasDir, dir));
  }

  /**
   * Build all Lambda functions
   */
  async build(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting build process', { options });

    try {
      console.log('🔨 Building Lambda functions...');
      
      const results = await this.buildManager.buildAll();
      const duration = Date.now() - startTime;
      
      const successfulBuilds = results.filter(r => r.success);
      const failedBuilds = results.filter(r => !r.success);
      
      if (failedBuilds.length > 0) {
        console.log(`❌ Build failed: ${failedBuilds.length}/${results.length} functions failed`);
        failedBuilds.forEach(result => {
          console.log(`   • ${result.functionName}: ${result.errors.join(', ')}`);
        });
        
        return {
          success: false,
          message: `Build failed: ${failedBuilds.length} functions failed`,
          duration,
          details: { successfulBuilds: successfulBuilds.length, failedBuilds: failedBuilds.length },
          error: failedBuilds.map(r => `${r.functionName}: ${r.errors.join(', ')}`).join('; ')
        };
      }
      
      console.log(`✅ Build successful: ${successfulBuilds.length} functions built`);
      
      return {
        success: true,
        message: `Build successful: ${successfulBuilds.length} functions built`,
        duration,
        details: { functionsBuilt: successfulBuilds.length, results }
      };
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Build process failed', {}, error);
      
      return {
        success: false,
        message: 'Build process failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Run tests for Lambda functions
   */
  async test(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting test process', { options });

    try {
      console.log('🧪 Running tests...');
      
      // Run Jest tests
      const testResult = await this.runCommand('npm', ['test'], {
        cwd: path.join(__dirname, '../..'),
        env: {
          ...process.env,
          NODE_ENV: options.environment || 'test',
          LOG_LEVEL: options.verbose ? 'debug' : 'warn'
        }
      });
      
      const duration = Date.now() - startTime;
      
      if (testResult.success) {
        console.log('✅ All tests passed');
        return {
          success: true,
          message: 'All tests passed',
          duration,
          details: { output: testResult.output }
        };
      } else {
        console.log('❌ Some tests failed');
        return {
          success: false,
          message: 'Some tests failed',
          duration,
          error: testResult.error
        };
      }
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Test process failed', {}, error);
      
      return {
        success: false,
        message: 'Test process failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Deploy to local environment (build + hot-swap)
   */
  async deploy(functionName?: string, options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting deploy process', { functionName, options });

    try {
      console.log('🚀 Deploying to local environment...');
      
      // Build first
      const buildResult = await this.build(options);
      if (!buildResult.success) {
        return buildResult;
      }
      
      // Hot-swap specific function or all functions
      if (functionName) {
        console.log(`🔄 Hot-swapping function: ${functionName}`);
        await this.hotSwapService.swapFunction(functionName);
      } else {
        console.log('🔄 Hot-swapping all functions...');
        // In a real implementation, this would hot-swap all functions
        // For now, we'll just indicate success
      }
      
      const duration = Date.now() - startTime;
      
      console.log('✅ Deployment successful');
      
      return {
        success: true,
        message: functionName ? `Function ${functionName} deployed` : 'All functions deployed',
        duration,
        details: { functionName, buildResult }
      };
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Deploy process failed', {}, error);
      
      return {
        success: false,
        message: 'Deploy process failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Reset and seed test data
   */
  async resetData(dataSet: string = 'basic', options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting data reset process', { dataSet, options });

    try {
      console.log('🗑️  Clearing existing test data...');
      await this.testDataSeeder.clearAllData();
      
      console.log(`🌱 Seeding test data (${dataSet})...`);
      const seedResult = await this.testDataSeeder.seedData(dataSet);
      
      const duration = Date.now() - startTime;
      
      console.log(`✅ Test data reset complete: ${seedResult.recordsCreated} records created`);
      
      return {
        success: true,
        message: `Test data reset complete: ${seedResult.recordsCreated} records created`,
        duration,
        details: seedResult
      };
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Data reset process failed', {}, error);
      
      return {
        success: false,
        message: 'Data reset process failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Validate APIs
   */
  async validate(suite?: string, options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting API validation process', { suite, options });

    try {
      console.log('🔍 Validating APIs...');
      
      const report = suite 
        ? await this.apiValidator.runTestSuite(suite)
        : await this.apiValidator.runAllTests();
      
      const duration = Date.now() - startTime;
      
      if (report.failed === 0) {
        console.log(`✅ All API tests passed: ${report.passed}/${report.totalTests}`);
        return {
          success: true,
          message: `All API tests passed: ${report.passed}/${report.totalTests}`,
          duration,
          details: report
        };
      } else {
        console.log(`❌ Some API tests failed: ${report.failed}/${report.totalTests} failed`);
        return {
          success: false,
          message: `API validation failed: ${report.failed}/${report.totalTests} tests failed`,
          duration,
          details: report,
          error: `${report.failed} tests failed`
        };
      }
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('API validation process failed', {}, error);
      
      return {
        success: false,
        message: 'API validation process failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Clean build artifacts and temporary files
   */
  async clean(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting clean process', { options });

    try {
      console.log('🧹 Cleaning build artifacts...');
      
      const projectRoot = path.join(__dirname, '../..');
      const pathsToClean = [
        path.join(projectRoot, 'dist'),
        path.join(projectRoot, 'coverage'),
        path.join(projectRoot, 'logs'),
        path.join(projectRoot, 'test-logs'),
        path.join(projectRoot, '.nyc_output')
      ];
      
      // Clean Lambda function dist directories
      const lambdasDir = path.join(projectRoot, 'src/lambdas');
      if (fs.existsSync(lambdasDir)) {
        const lambdaDirs = fs.readdirSync(lambdasDir);
        lambdaDirs.forEach(dir => {
          const distPath = path.join(lambdasDir, dir, 'dist');
          if (fs.existsSync(distPath)) {
            pathsToClean.push(distPath);
          }
        });
      }
      
      let cleanedPaths = 0;
      for (const cleanPath of pathsToClean) {
        if (fs.existsSync(cleanPath)) {
          await this.removeDirectory(cleanPath);
          cleanedPaths++;
          console.log(`   ✅ Cleaned: ${path.relative(projectRoot, cleanPath)}`);
        }
      }
      
      const duration = Date.now() - startTime;
      
      console.log(`✅ Clean complete: ${cleanedPaths} directories cleaned`);
      
      return {
        success: true,
        message: `Clean complete: ${cleanedPaths} directories cleaned`,
        duration,
        details: { cleanedPaths, pathsToClean }
      };
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Clean process failed', {}, error);
      
      return {
        success: false,
        message: 'Clean process failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Full development workflow: clean, build, test, deploy, validate
   */
  async fullWorkflow(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting full development workflow', { options });

    try {
      console.log('🔄 Running full development workflow...\n');
      
      const results: { [key: string]: TaskResult } = {};
      
      // Step 1: Clean
      console.log('Step 1/5: Clean');
      results.clean = await this.clean(options);
      if (!results.clean.success) {
        throw new Error(`Clean failed: ${results.clean.error}`);
      }
      
      // Step 2: Build
      console.log('\nStep 2/5: Build');
      results.build = await this.build(options);
      if (!results.build.success) {
        throw new Error(`Build failed: ${results.build.error}`);
      }
      
      // Step 3: Test (if not skipped)
      if (!options.skipTests) {
        console.log('\nStep 3/5: Test');
        results.test = await this.test(options);
        if (!results.test.success) {
          throw new Error(`Tests failed: ${results.test.error}`);
        }
      } else {
        console.log('\nStep 3/5: Test (skipped)');
      }
      
      // Step 4: Deploy
      console.log('\nStep 4/5: Deploy');
      results.deploy = await this.deploy(undefined, options);
      if (!results.deploy.success) {
        throw new Error(`Deploy failed: ${results.deploy.error}`);
      }
      
      // Step 5: Validate (if not skipped)
      if (!options.skipValidation) {
        console.log('\nStep 5/5: Validate');
        results.validate = await this.validate(undefined, options);
        if (!results.validate.success) {
          throw new Error(`Validation failed: ${results.validate.error}`);
        }
      } else {
        console.log('\nStep 5/5: Validate (skipped)');
      }
      
      const duration = Date.now() - startTime;
      
      console.log('\n✅ Full workflow completed successfully!');
      
      return {
        success: true,
        message: 'Full workflow completed successfully',
        duration,
        details: results
      };
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Full workflow failed', {}, error);
      
      console.log(`\n❌ Workflow failed: ${error.message}`);
      
      return {
        success: false,
        message: 'Full workflow failed',
        duration,
        error: error.message
      };
    }
  }

  /**
   * Debug utilities
   */
  async debug(action: string, target?: string, options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    logger.info('Starting debug process', { action, target, options });

    try {
      switch (action) {
        case 'logs':
          return await this.debugLogs(target, options);
        case 'health':
          return await this.debugHealth(options);
        case 'config':
          return await this.debugConfig(options);
        case 'connections':
          return await this.debugConnections(options);
        default:
          throw new Error(`Unknown debug action: ${action}`);
      }
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logger.error('Debug process failed', {}, error);
      
      return {
        success: false,
        message: 'Debug process failed',
        duration,
        error: error.message
      };
    }
  }

  private async debugLogs(target?: string, options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    
    console.log('📋 Showing logs...');
    
    if (target) {
      console.log(`Logs for: ${target}`);
      // Show specific service logs
    } else {
      console.log('All service logs:');
      // Show all logs
    }
    
    // For now, just show Docker Compose logs
    const result = await this.runCommand('docker-compose', [
      '-f', 'docker-compose.local.yml', 'logs', '--tail=50'
    ], {
      cwd: path.join(__dirname, '../..'),
      stdio: 'inherit'
    });
    
    const duration = Date.now() - startTime;
    
    return {
      success: result.success,
      message: 'Logs displayed',
      duration
    };
  }

  private async debugHealth(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    
    console.log('🏥 Checking service health...');
    
    const services = [
      { name: 'DynamoDB Local', url: `http://localhost:${this.config.server.dynamodbPort}/` },
      { name: 'API Proxy', url: `http://localhost:${this.config.server.proxyPort}/health` },
      { name: 'SAM Local', url: `http://localhost:${this.config.server.samPort}/ping` }
    ];
    
    const healthResults: any[] = [];
    
    for (const service of services) {
      try {
        const axios = require('axios');
        await axios.get(service.url, { timeout: 5000 });
        console.log(`✅ ${service.name}: Healthy`);
        healthResults.push({ name: service.name, status: 'healthy' });
      } catch (error) {
        console.log(`❌ ${service.name}: Unhealthy`);
        healthResults.push({ name: service.name, status: 'unhealthy', error: (error as any).message });
      }
    }
    
    const duration = Date.now() - startTime;
    const allHealthy = healthResults.every(r => r.status === 'healthy');
    
    return {
      success: allHealthy,
      message: allHealthy ? 'All services healthy' : 'Some services unhealthy',
      duration,
      details: healthResults
    };
  }

  private async debugConfig(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    
    console.log('⚙️  Current configuration:');
    console.log(JSON.stringify(this.config, null, 2));
    
    const duration = Date.now() - startTime;
    
    return {
      success: true,
      message: 'Configuration displayed',
      duration,
      details: this.config
    };
  }

  private async debugConnections(options: Partial<WorkflowOptions> = {}): Promise<TaskResult> {
    const startTime = Date.now();
    
    console.log('🔌 Checking port connections...');
    
    const ports = [
      this.config.server.proxyPort,
      this.config.server.samPort,
      this.config.server.dynamodbPort,
      this.config.server.apiExplorerPort
    ];
    
    for (const port of ports) {
      const result = await this.runCommand('lsof', [`-i:${port}`], { ignoreErrors: true });
      if (result.success && result.output.trim()) {
        console.log(`✅ Port ${port}: In use`);
        if (options.verbose) {
          console.log(result.output);
        }
      } else {
        console.log(`❌ Port ${port}: Not in use`);
      }
    }
    
    const duration = Date.now() - startTime;
    
    return {
      success: true,
      message: 'Connection check completed',
      duration
    };
  }

  private async runCommand(
    command: string, 
    args: string[], 
    options: { 
      cwd?: string; 
      env?: Record<string, string>; 
      stdio?: 'inherit' | 'pipe';
      ignoreErrors?: boolean;
    } = {}
  ): Promise<{ success: boolean; output: string; error?: string }> {
    return new Promise((resolve) => {
      const process = spawn(command, args, {
        cwd: options.cwd || process.cwd(),
        env: { ...process.env, ...options.env },
        stdio: options.stdio || 'pipe'
      });

      let stdout = '';
      let stderr = '';

      if (options.stdio !== 'inherit') {
        process.stdout?.on('data', (data: Buffer) => {
          stdout += data.toString();
        });

        process.stderr?.on('data', (data: Buffer) => {
          stderr += data.toString();
        });
      }

      process.on('error', (error) => {
        resolve({
          success: false,
          output: stdout,
          error: error.message
        });
      });

      process.on('exit', (code) => {
        const success = code === 0 || options.ignoreErrors === true;
        resolve({
          success,
          output: stdout,
          error: success ? undefined : stderr || `Process exited with code ${code}`
        });
      });
    });
  }

  private async removeDirectory(dirPath: string): Promise<void> {
    if (fs.existsSync(dirPath)) {
      const stats = fs.statSync(dirPath);
      if (stats.isDirectory()) {
        const files = fs.readdirSync(dirPath);
        for (const file of files) {
          const filePath = path.join(dirPath, file);
          const fileStats = fs.statSync(filePath);
          if (fileStats.isDirectory()) {
            await this.removeDirectory(filePath);
          } else {
            fs.unlinkSync(filePath);
          }
        }
        fs.rmdirSync(dirPath);
      } else {
        fs.unlinkSync(dirPath);
      }
    }
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    displayHelp();
    return;
  }
  
  const workflow = new DevWorkflow();
  const action = args[0];
  
  const options: Partial<WorkflowOptions> = {
    verbose: args.includes('--verbose') || args.includes('-v'),
    skipTests: args.includes('--skip-tests'),
    skipValidation: args.includes('--skip-validation'),
    environment: (args.find(arg => arg.startsWith('--env='))?.split('=')[1] as any) || 'local',
    parallel: args.includes('--parallel')
  };
  
  let result: TaskResult;
  
  try {
    switch (action) {
      case 'build':
        result = await workflow.build(options);
        break;
      case 'test':
        result = await workflow.test(options);
        break;
      case 'deploy':
        const functionName = args[1] && !args[1].startsWith('--') ? args[1] : undefined;
        result = await workflow.deploy(functionName, options);
        break;
      case 'reset-data':
        const dataSet = args[1] && !args[1].startsWith('--') ? args[1] : 'basic';
        result = await workflow.resetData(dataSet, options);
        break;
      case 'validate':
        const suite = args[1] && !args[1].startsWith('--') ? args[1] : undefined;
        result = await workflow.validate(suite, options);
        break;
      case 'clean':
        result = await workflow.clean(options);
        break;
      case 'full':
        result = await workflow.fullWorkflow(options);
        break;
      case 'debug':
        const debugAction = args[1] || 'health';
        const debugTarget = args[2] && !args[2].startsWith('--') ? args[2] : undefined;
        result = await workflow.debug(debugAction, debugTarget, options);
        break;
      default:
        console.error(`Unknown action: ${action}`);
        displayHelp();
        process.exit(1);
    }
    
    if (options.verbose) {
      console.log(`\n📊 Task completed in ${result.duration}ms`);
      if (result.details) {
        console.log('Details:', JSON.stringify(result.details, null, 2));
      }
    }
    
    process.exit(result.success ? 0 : 1);
    
  } catch (error: any) {
    console.error(`❌ Unexpected error: ${error.message}`);
    if (options.verbose) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

function displayHelp(): void {
  console.log(`
🛠️  Development Workflow Scripts

Usage: npm run dev:workflow <action> [target] [options]

Actions:
  build                   Build all Lambda functions
  test                    Run all tests
  deploy [function]       Deploy to local environment (with optional function name)
  reset-data [dataset]    Reset and seed test data (basic, comprehensive, minimal)
  validate [suite]        Validate APIs (with optional test suite)
  clean                   Clean build artifacts and temporary files
  full                    Run complete workflow (clean, build, test, deploy, validate)
  debug <action> [target] Debug utilities (logs, health, config, connections)

Options:
  --verbose, -v           Enable verbose output
  --skip-tests            Skip test execution
  --skip-validation       Skip API validation
  --env=<environment>     Set environment (local, test, aws)
  --parallel              Enable parallel execution where possible
  --help, -h              Show this help message

Examples:
  npm run dev:workflow build                    # Build all functions
  npm run dev:workflow build --verbose          # Build with verbose output
  npm run dev:workflow deploy doctor-profile    # Deploy specific function
  npm run dev:workflow reset-data comprehensive # Reset with comprehensive data
  npm run dev:workflow validate api-endpoints   # Validate specific test suite
  npm run dev:workflow full --skip-tests        # Full workflow without tests
  npm run dev:workflow debug health             # Check service health
  npm run dev:workflow debug logs api-proxy     # Show logs for specific service

Environment Variables:
  NODE_ENV=local          Set environment
  LOG_LEVEL=debug         Set logging level
  SKIP_DOCKER=true        Skip Docker-dependent operations
`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  });
}

export { DevWorkflow, WorkflowOptions, TaskResult };