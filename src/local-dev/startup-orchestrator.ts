/**
 * Local Development Startup Orchestrator
 * Manages the complete startup sequence for the local development environment
 */

import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';
import { SAMLocalManager } from './sam-manager';
import { TestDataSeeder } from './test-data-seeder';
import { BuildManager } from './build-manager';

export interface ServiceConfig {
  name: string;
  command: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string>;
  healthCheck: {
    url: string;
    timeout: number;
    retries: number;
    interval: number;
  };
  dependencies: string[];
  critical: boolean;
}

export interface StartupStatus {
  phase: 'initializing' | 'starting' | 'health-checking' | 'ready' | 'failed';
  services: Record<string, ServiceStatus>;
  startTime: Date;
  readyTime?: Date;
  errors: string[];
}

export interface ServiceStatus {
  name: string;
  status: 'pending' | 'starting' | 'running' | 'healthy' | 'failed' | 'stopped';
  pid?: number;
  startTime?: Date;
  healthyTime?: Date;
  error?: string;
  dependencies: string[];
  dependenciesMet: boolean;
}

export class StartupOrchestrator {
  private logger = createLogger('startup-orchestrator');
  private config = configManager.loadConfig();
  private services: Map<string, ServiceConfig> = new Map();
  private processes: Map<string, ChildProcess> = new Map();
  private status: StartupStatus;
  private samManager: SAMLocalManager;
  private testDataSeeder: TestDataSeeder;
  private buildManager: BuildManager;

  constructor() {
    this.status = {
      phase: 'initializing',
      services: {},
      startTime: new Date(),
      errors: []
    };

    this.samManager = new SAMLocalManager();
    this.testDataSeeder = new TestDataSeeder();
    this.buildManager = new BuildManager({
      rootDir: path.join(__dirname, '../..'),
      lambdaDirs: this.getLambdaDirectories(),
      outputDir: path.join(__dirname, '../../dist'),
      watchMode: false
    });

    this.initializeServices();
  }

  private initializeServices(): void {
    // Define service configurations with dependencies
    const serviceConfigs: ServiceConfig[] = [
      {
        name: 'docker-compose',
        command: 'docker-compose',
        args: ['-f', 'docker-compose.local.yml', 'up', '-d'],
        cwd: path.join(__dirname, '../..'),
        healthCheck: {
          url: 'http://localhost:8000/',
          timeout: 5000,
          retries: 12,
          interval: 5000
        },
        dependencies: [],
        critical: true
      },
      {
        name: 'dynamodb-setup',
        command: 'node',
        args: ['scripts/setup-local-dynamodb.js'],
        cwd: path.join(__dirname, '../..'),
        healthCheck: {
          url: 'http://localhost:8000/',
          timeout: 3000,
          retries: 5,
          interval: 2000
        },
        dependencies: ['docker-compose'],
        critical: true
      },
      {
        name: 'lambda-build',
        command: 'npm',
        args: ['run', 'build:lambdas'],
        cwd: path.join(__dirname, '../..'),
        healthCheck: {
          url: 'file://check-build-output',
          timeout: 1000,
          retries: 1,
          interval: 1000
        },
        dependencies: ['dynamodb-setup'],
        critical: true
      },
      {
        name: 'sam-local',
        command: 'sam',
        args: [
          'local', 'start-api',
          '--template-file', path.join(__dirname, 'template.yaml'),
          '--port', this.config.server.samPort.toString(),
          '--host', '0.0.0.0',
          '--docker-network', 'telehealth-local-network'
        ],
        cwd: path.join(__dirname, '../..'),
        env: {
          DOCKER_HOST: process.env.DOCKER_HOST || 'unix:///var/run/docker.sock'
        },
        healthCheck: {
          url: `http://localhost:${this.config.server.samPort}/ping`,
          timeout: 5000,
          retries: 20,
          interval: 3000
        },
        dependencies: ['lambda-build'],
        critical: true
      },
      {
        name: 'api-proxy',
        command: 'npx',
        args: ['ts-node', 'src/local-dev/proxy-server.ts'],
        cwd: path.join(__dirname, '../..'),
        env: {
          NODE_ENV: 'local',
          LOG_LEVEL: 'debug'
        },
        healthCheck: {
          url: `http://localhost:${this.config.server.proxyPort}/health`,
          timeout: 5000,
          retries: 10,
          interval: 2000
        },
        dependencies: ['sam-local'],
        critical: true
      },
      {
        name: 'test-data-seeding',
        command: 'node',
        args: ['scripts/seed-test-data.js'],
        cwd: path.join(__dirname, '../..'),
        healthCheck: {
          url: 'internal://test-data-validation',
          timeout: 10000,
          retries: 3,
          interval: 2000
        },
        dependencies: ['api-proxy'],
        critical: false
      }
    ];

    // Initialize service status
    serviceConfigs.forEach(config => {
      this.services.set(config.name, config);
      this.status.services[config.name] = {
        name: config.name,
        status: 'pending',
        dependencies: config.dependencies,
        dependenciesMet: config.dependencies.length === 0
      };
    });

    this.logger.info('Services initialized', {
      serviceCount: serviceConfigs.length,
      criticalServices: serviceConfigs.filter(s => s.critical).length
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
   * Start the complete local development environment
   */
  async start(): Promise<void> {
    this.logger.info('Starting local development environment');
    this.status.phase = 'starting';

    try {
      // Check prerequisites
      await this.checkPrerequisites();

      // Create necessary directories
      await this.createDirectories();

      // Start services in dependency order
      await this.startServicesInOrder();

      // Perform health checks
      await this.performHealthChecks();

      // Seed test data if configured
      if (this.config.testing.autoValidation) {
        await this.seedTestData();
      }

      this.status.phase = 'ready';
      this.status.readyTime = new Date();

      this.logger.info('Local development environment ready', {
        totalTime: this.status.readyTime.getTime() - this.status.startTime.getTime(),
        servicesRunning: Object.values(this.status.services).filter(s => s.status === 'healthy').length
      });

      this.displayReadyMessage();

    } catch (error: any) {
      this.status.phase = 'failed';
      this.status.errors.push(error.message);
      this.logger.error('Startup failed', {}, error);
      throw error;
    }
  }

  /**
   * Stop all services
   */
  async stop(): Promise<void> {
    this.logger.info('Stopping local development environment');

    const stopPromises: Promise<void>[] = [];

    // Stop processes in reverse dependency order
    const serviceNames = Array.from(this.services.keys()).reverse();
    
    for (const serviceName of serviceNames) {
      const process = this.processes.get(serviceName);
      if (process) {
        stopPromises.push(this.stopService(serviceName));
      }
    }

    await Promise.all(stopPromises);

    // Stop Docker services
    await this.stopDockerServices();

    this.logger.info('Local development environment stopped');
  }

  /**
   * Restart the entire environment
   */
  async restart(): Promise<void> {
    this.logger.info('Restarting local development environment');
    await this.stop();
    await new Promise(resolve => setTimeout(resolve, 3000)); // Wait 3 seconds
    await this.start();
  }

  /**
   * Get current status
   */
  getStatus(): StartupStatus {
    return { ...this.status };
  }

  private async checkPrerequisites(): Promise<void> {
    this.logger.info('Checking prerequisites');

    const requirements = [
      { name: 'Docker', command: 'docker', args: ['--version'] },
      { name: 'Docker Compose', command: 'docker-compose', args: ['--version'] },
      { name: 'Node.js', command: 'node', args: ['--version'] },
      { name: 'npm', command: 'npm', args: ['--version'] },
      { name: 'AWS SAM CLI', command: 'sam', args: ['--version'] }
    ];

    for (const req of requirements) {
      try {
        await this.executeCommand(req.command, req.args, { timeout: 5000 });
        this.logger.debug(`${req.name} is available`);
      } catch (error) {
        throw new Error(`${req.name} is not installed or not available in PATH`);
      }
    }

    this.logger.info('All prerequisites satisfied');
  }

  private async createDirectories(): Promise<void> {
    const directories = [
      'docker/dynamodb',
      'logs',
      'test-logs',
      'dist'
    ];

    const projectRoot = path.join(__dirname, '../..');
    
    for (const dir of directories) {
      const fullPath = path.join(projectRoot, dir);
      if (!fs.existsSync(fullPath)) {
        fs.mkdirSync(fullPath, { recursive: true });
        this.logger.debug(`Created directory: ${dir}`);
      }
    }
  }

  private async startServicesInOrder(): Promise<void> {
    const startedServices = new Set<string>();
    const maxIterations = this.services.size * 2; // Prevent infinite loops
    let iteration = 0;

    while (startedServices.size < this.services.size && iteration < maxIterations) {
      iteration++;
      let servicesStartedThisIteration = 0;

      for (const [serviceName, serviceConfig] of this.services) {
        if (startedServices.has(serviceName)) {
          continue;
        }

        // Check if dependencies are met
        const dependenciesMet = serviceConfig.dependencies.every(dep => 
          startedServices.has(dep) && 
          this.status.services[dep].status === 'healthy'
        );

        if (!dependenciesMet) {
          continue;
        }

        this.logger.info(`Starting service: ${serviceName}`);
        await this.startService(serviceName, serviceConfig);
        startedServices.add(serviceName);
        servicesStartedThisIteration++;
      }

      if (servicesStartedThisIteration === 0) {
        // No services started this iteration - check for circular dependencies or failures
        const pendingServices = Array.from(this.services.keys())
          .filter(name => !startedServices.has(name));
        
        throw new Error(`Unable to start services due to unmet dependencies: ${pendingServices.join(', ')}`);
      }

      // Small delay between iterations
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    if (iteration >= maxIterations) {
      throw new Error('Maximum iterations reached while starting services');
    }
  }

  private async startService(serviceName: string, serviceConfig: ServiceConfig): Promise<void> {
    this.status.services[serviceName].status = 'starting';
    this.status.services[serviceName].startTime = new Date();

    try {
      if (serviceName === 'lambda-build') {
        // Special handling for build process
        await this.buildLambdas();
        this.status.services[serviceName].status = 'running';
        return;
      }

      if (serviceName === 'test-data-seeding') {
        // Special handling for test data seeding
        await this.seedTestData();
        this.status.services[serviceName].status = 'running';
        return;
      }

      // Start the process
      const process = spawn(serviceConfig.command, serviceConfig.args, {
        cwd: serviceConfig.cwd || process.cwd(),
        env: { ...process.env, ...serviceConfig.env },
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: false
      });

      this.processes.set(serviceName, process);
      this.status.services[serviceName].pid = process.pid;

      // Handle process output
      process.stdout?.on('data', (data: Buffer) => {
        this.logger.debug(`${serviceName} stdout`, { output: data.toString().trim() });
      });

      process.stderr?.on('data', (data: Buffer) => {
        this.logger.debug(`${serviceName} stderr`, { output: data.toString().trim() });
      });

      process.on('error', (error) => {
        this.logger.error(`${serviceName} process error`, {}, error);
        this.status.services[serviceName].status = 'failed';
        this.status.services[serviceName].error = error.message;
      });

      process.on('exit', (code, signal) => {
        this.logger.info(`${serviceName} process exited`, { code, signal });
        if (this.status.services[serviceName].status === 'running' || 
            this.status.services[serviceName].status === 'healthy') {
          this.status.services[serviceName].status = 'stopped';
        }
      });

      this.status.services[serviceName].status = 'running';

      // Wait a moment for the process to stabilize
      await new Promise(resolve => setTimeout(resolve, 2000));

    } catch (error: any) {
      this.status.services[serviceName].status = 'failed';
      this.status.services[serviceName].error = error.message;
      throw error;
    }
  }

  private async performHealthChecks(): Promise<void> {
    this.logger.info('Performing health checks');
    this.status.phase = 'health-checking';

    const healthCheckPromises = Array.from(this.services.entries()).map(
      ([serviceName, serviceConfig]) => this.performServiceHealthCheck(serviceName, serviceConfig)
    );

    const results = await Promise.allSettled(healthCheckPromises);
    
    const failedHealthChecks = results
      .map((result, index) => ({ result, serviceName: Array.from(this.services.keys())[index] }))
      .filter(({ result }) => result.status === 'rejected')
      .map(({ serviceName }) => serviceName);

    if (failedHealthChecks.length > 0) {
      const criticalFailures = failedHealthChecks.filter(serviceName => 
        this.services.get(serviceName)?.critical
      );

      if (criticalFailures.length > 0) {
        throw new Error(`Critical services failed health checks: ${criticalFailures.join(', ')}`);
      } else {
        this.logger.warn('Non-critical services failed health checks', {
          failedServices: failedHealthChecks
        });
      }
    }
  }

  private async performServiceHealthCheck(serviceName: string, serviceConfig: ServiceConfig): Promise<void> {
    const { healthCheck } = serviceConfig;
    let attempt = 0;

    while (attempt < healthCheck.retries) {
      attempt++;
      
      try {
        if (healthCheck.url.startsWith('http')) {
          await axios.get(healthCheck.url, { timeout: healthCheck.timeout });
        } else if (healthCheck.url === 'file://check-build-output') {
          await this.checkBuildOutput();
        } else if (healthCheck.url === 'internal://test-data-validation') {
          await this.validateTestData();
        }

        this.status.services[serviceName].status = 'healthy';
        this.status.services[serviceName].healthyTime = new Date();
        
        this.logger.info(`Health check passed for ${serviceName}`, { attempt });
        return;

      } catch (error: any) {
        this.logger.debug(`Health check failed for ${serviceName}`, {
          attempt,
          maxAttempts: healthCheck.retries,
          error: error.message
        });

        if (attempt < healthCheck.retries) {
          await new Promise(resolve => setTimeout(resolve, healthCheck.interval));
        }
      }
    }

    this.status.services[serviceName].status = 'failed';
    this.status.services[serviceName].error = `Health check failed after ${healthCheck.retries} attempts`;
    throw new Error(`Health check failed for ${serviceName}`);
  }

  private async buildLambdas(): Promise<void> {
    this.logger.info('Building Lambda functions');
    const results = await this.buildManager.buildAll();
    
    const failedBuilds = results.filter(r => !r.success);
    if (failedBuilds.length > 0) {
      throw new Error(`Lambda build failed: ${failedBuilds.map(r => r.functionName).join(', ')}`);
    }

    this.logger.info('Lambda functions built successfully', {
      functionsBuilt: results.length
    });
  }

  private async checkBuildOutput(): Promise<void> {
    const distDir = path.join(__dirname, '../../dist');
    if (!fs.existsSync(distDir)) {
      throw new Error('Build output directory not found');
    }

    const buildFiles = fs.readdirSync(distDir);
    if (buildFiles.length === 0) {
      throw new Error('No build output files found');
    }
  }

  private async seedTestData(): Promise<void> {
    if (!this.config.testing.autoValidation) {
      return;
    }

    this.logger.info('Seeding test data');
    await this.testDataSeeder.seedData(this.config.testing.testDataSet);
    this.logger.info('Test data seeded successfully');
  }

  private async validateTestData(): Promise<void> {
    const result = await this.testDataSeeder.validateData();
    if (!result.valid) {
      throw new Error(`Test data validation failed: ${result.errors?.join(', ')}`);
    }
  }

  private async stopService(serviceName: string): Promise<void> {
    const process = this.processes.get(serviceName);
    if (!process) {
      return;
    }

    this.logger.info(`Stopping service: ${serviceName}`);

    return new Promise((resolve) => {
      process.on('exit', () => {
        this.processes.delete(serviceName);
        this.status.services[serviceName].status = 'stopped';
        resolve();
      });

      // Try graceful shutdown first
      process.kill('SIGTERM');

      // Force kill after 10 seconds
      setTimeout(() => {
        if (!process.killed) {
          process.kill('SIGKILL');
        }
      }, 10000);
    });
  }

  private async stopDockerServices(): Promise<void> {
    try {
      await this.executeCommand('docker-compose', [
        '-f', 'docker-compose.local.yml', 'down', '--remove-orphans'
      ], {
        cwd: path.join(__dirname, '../..'),
        timeout: 30000
      });
    } catch (error) {
      this.logger.warn('Failed to stop Docker services', {}, error);
    }
  }

  private async executeCommand(
    command: string, 
    args: string[], 
    options: { cwd?: string; timeout?: number } = {}
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const process = spawn(command, args, {
        cwd: options.cwd || process.cwd(),
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';

      process.stdout?.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      process.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      process.on('error', reject);

      process.on('exit', (code) => {
        if (code === 0) {
          resolve(stdout);
        } else {
          reject(new Error(`Command failed with code ${code}: ${stderr}`));
        }
      });

      if (options.timeout) {
        setTimeout(() => {
          process.kill('SIGKILL');
          reject(new Error('Command timeout'));
        }, options.timeout);
      }
    });
  }

  private displayReadyMessage(): void {
    const totalTime = this.status.readyTime!.getTime() - this.status.startTime.getTime();
    const healthyServices = Object.values(this.status.services).filter(s => s.status === 'healthy');

    console.log('\n🎉 Local Development Environment Ready!');
    console.log(`⏱️  Total startup time: ${Math.round(totalTime / 1000)}s`);
    console.log(`✅ Services running: ${healthyServices.length}/${Object.keys(this.status.services).length}`);
    console.log('\n📋 Service URLs:');
    console.log(`   API Explorer:     http://localhost:${this.config.server.apiExplorerPort}`);
    console.log(`   API Proxy:        http://localhost:${this.config.server.proxyPort}`);
    console.log(`   SAM Local:        http://localhost:${this.config.server.samPort}`);
    console.log(`   DynamoDB Local:   http://localhost:${this.config.server.dynamodbPort}`);
    console.log(`   DynamoDB Admin:   http://localhost:8001`);
    console.log('\n🔧 Management Commands:');
    console.log('   Stop environment:     npm run dev:stop');
    console.log('   Restart environment:  npm run dev:restart');
    console.log('   View logs:            npm run dev:logs');
    console.log('   Service status:       npm run dev:status');
    console.log('\n📊 Next Steps:');
    console.log('   1. Open API Explorer to test endpoints');
    console.log('   2. Check service health at proxy/health endpoint');
    console.log('   3. Start developing with hot-swap enabled');
    console.log('');
  }
}