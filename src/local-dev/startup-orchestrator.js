"use strict";
/**
 * Local Development Startup Orchestrator
 * Manages the complete startup sequence for the local development environment
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StartupOrchestrator = void 0;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const axios_1 = __importDefault(require("axios"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const sam_manager_1 = require("./sam-manager");
const test_data_seeder_1 = require("./test-data-seeder");
const build_manager_1 = require("./build-manager");
class StartupOrchestrator {
    constructor() {
        this.logger = (0, logger_1.createLogger)('startup-orchestrator');
        this.config = config_manager_1.configManager.loadConfig();
        this.services = new Map();
        this.processes = new Map();
        this.status = {
            phase: 'initializing',
            services: {},
            startTime: new Date(),
            errors: []
        };
        this.samManager = new sam_manager_1.SAMLocalManager();
        this.testDataSeeder = new test_data_seeder_1.TestDataSeeder();
        this.buildManager = new build_manager_1.BuildManager({
            rootDir: path.join(__dirname, '../..'),
            lambdaDirs: this.getLambdaDirectories(),
            outputDir: path.join(__dirname, '../../dist'),
            watchMode: false
        });
        this.initializeServices();
    }
    initializeServices() {
        // Define service configurations with dependencies
        const serviceConfigs = [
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
    getLambdaDirectories() {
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
    async start() {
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
        }
        catch (error) {
            this.status.phase = 'failed';
            this.status.errors.push(error.message);
            this.logger.error('Startup failed', {}, error);
            throw error;
        }
    }
    /**
     * Stop all services
     */
    async stop() {
        this.logger.info('Stopping local development environment');
        const stopPromises = [];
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
    async restart() {
        this.logger.info('Restarting local development environment');
        await this.stop();
        await new Promise(resolve => setTimeout(resolve, 3000)); // Wait 3 seconds
        await this.start();
    }
    /**
     * Get current status
     */
    getStatus() {
        return { ...this.status };
    }
    async checkPrerequisites() {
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
            }
            catch (error) {
                throw new Error(`${req.name} is not installed or not available in PATH`);
            }
        }
        this.logger.info('All prerequisites satisfied');
    }
    async createDirectories() {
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
    async startServicesInOrder() {
        const startedServices = new Set();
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
                const dependenciesMet = serviceConfig.dependencies.every(dep => startedServices.has(dep) &&
                    this.status.services[dep].status === 'healthy');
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
    async startService(serviceName, serviceConfig) {
        var _a, _b;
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
            const process = (0, child_process_1.spawn)(serviceConfig.command, serviceConfig.args, {
                cwd: serviceConfig.cwd || process.cwd(),
                env: { ...process.env, ...serviceConfig.env },
                stdio: ['pipe', 'pipe', 'pipe'],
                detached: false
            });
            this.processes.set(serviceName, process);
            this.status.services[serviceName].pid = process.pid;
            // Handle process output
            (_a = process.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
                this.logger.debug(`${serviceName} stdout`, { output: data.toString().trim() });
            });
            (_b = process.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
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
        }
        catch (error) {
            this.status.services[serviceName].status = 'failed';
            this.status.services[serviceName].error = error.message;
            throw error;
        }
    }
    async performHealthChecks() {
        this.logger.info('Performing health checks');
        this.status.phase = 'health-checking';
        const healthCheckPromises = Array.from(this.services.entries()).map(([serviceName, serviceConfig]) => this.performServiceHealthCheck(serviceName, serviceConfig));
        const results = await Promise.allSettled(healthCheckPromises);
        const failedHealthChecks = results
            .map((result, index) => ({ result, serviceName: Array.from(this.services.keys())[index] }))
            .filter(({ result }) => result.status === 'rejected')
            .map(({ serviceName }) => serviceName);
        if (failedHealthChecks.length > 0) {
            const criticalFailures = failedHealthChecks.filter(serviceName => { var _a; return (_a = this.services.get(serviceName)) === null || _a === void 0 ? void 0 : _a.critical; });
            if (criticalFailures.length > 0) {
                throw new Error(`Critical services failed health checks: ${criticalFailures.join(', ')}`);
            }
            else {
                this.logger.warn('Non-critical services failed health checks', {
                    failedServices: failedHealthChecks
                });
            }
        }
    }
    async performServiceHealthCheck(serviceName, serviceConfig) {
        const { healthCheck } = serviceConfig;
        let attempt = 0;
        while (attempt < healthCheck.retries) {
            attempt++;
            try {
                if (healthCheck.url.startsWith('http')) {
                    await axios_1.default.get(healthCheck.url, { timeout: healthCheck.timeout });
                }
                else if (healthCheck.url === 'file://check-build-output') {
                    await this.checkBuildOutput();
                }
                else if (healthCheck.url === 'internal://test-data-validation') {
                    await this.validateTestData();
                }
                this.status.services[serviceName].status = 'healthy';
                this.status.services[serviceName].healthyTime = new Date();
                this.logger.info(`Health check passed for ${serviceName}`, { attempt });
                return;
            }
            catch (error) {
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
    async buildLambdas() {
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
    async checkBuildOutput() {
        const distDir = path.join(__dirname, '../../dist');
        if (!fs.existsSync(distDir)) {
            throw new Error('Build output directory not found');
        }
        const buildFiles = fs.readdirSync(distDir);
        if (buildFiles.length === 0) {
            throw new Error('No build output files found');
        }
    }
    async seedTestData() {
        if (!this.config.testing.autoValidation) {
            return;
        }
        this.logger.info('Seeding test data');
        await this.testDataSeeder.seedData(this.config.testing.testDataSet);
        this.logger.info('Test data seeded successfully');
    }
    async validateTestData() {
        var _a;
        const result = await this.testDataSeeder.validateData();
        if (!result.valid) {
            throw new Error(`Test data validation failed: ${(_a = result.errors) === null || _a === void 0 ? void 0 : _a.join(', ')}`);
        }
    }
    async stopService(serviceName) {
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
    async stopDockerServices() {
        try {
            await this.executeCommand('docker-compose', [
                '-f', 'docker-compose.local.yml', 'down', '--remove-orphans'
            ], {
                cwd: path.join(__dirname, '../..'),
                timeout: 30000
            });
        }
        catch (error) {
            this.logger.warn('Failed to stop Docker services', {}, error);
        }
    }
    async executeCommand(command, args, options = {}) {
        return new Promise((resolve, reject) => {
            var _a, _b;
            const process = (0, child_process_1.spawn)(command, args, {
                cwd: options.cwd || process.cwd(),
                stdio: ['pipe', 'pipe', 'pipe']
            });
            let stdout = '';
            let stderr = '';
            (_a = process.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
                stdout += data.toString();
            });
            (_b = process.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
                stderr += data.toString();
            });
            process.on('error', reject);
            process.on('exit', (code) => {
                if (code === 0) {
                    resolve(stdout);
                }
                else {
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
    displayReadyMessage() {
        const totalTime = this.status.readyTime.getTime() - this.status.startTime.getTime();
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
exports.StartupOrchestrator = StartupOrchestrator;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic3RhcnR1cC1vcmNoZXN0cmF0b3IuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJzdGFydHVwLW9yY2hlc3RyYXRvci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiO0FBQUE7OztHQUdHOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFFSCxpREFBb0Q7QUFDcEQsdUNBQXlCO0FBQ3pCLDJDQUE2QjtBQUM3QixrREFBMEI7QUFDMUIscURBQWlEO0FBQ2pELGdEQUFtRDtBQUNuRCwrQ0FBZ0Q7QUFDaEQseURBQW9EO0FBQ3BELG1EQUErQztBQXFDL0MsTUFBYSxtQkFBbUI7SUFVOUI7UUFUUSxXQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLHNCQUFzQixDQUFDLENBQUM7UUFDOUMsV0FBTSxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7UUFDcEMsYUFBUSxHQUErQixJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQ2pELGNBQVMsR0FBOEIsSUFBSSxHQUFHLEVBQUUsQ0FBQztRQU92RCxJQUFJLENBQUMsTUFBTSxHQUFHO1lBQ1osS0FBSyxFQUFFLGNBQWM7WUFDckIsUUFBUSxFQUFFLEVBQUU7WUFDWixTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7WUFDckIsTUFBTSxFQUFFLEVBQUU7U0FDWCxDQUFDO1FBRUYsSUFBSSxDQUFDLFVBQVUsR0FBRyxJQUFJLDZCQUFlLEVBQUUsQ0FBQztRQUN4QyxJQUFJLENBQUMsY0FBYyxHQUFHLElBQUksaUNBQWMsRUFBRSxDQUFDO1FBQzNDLElBQUksQ0FBQyxZQUFZLEdBQUcsSUFBSSw0QkFBWSxDQUFDO1lBQ25DLE9BQU8sRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxPQUFPLENBQUM7WUFDdEMsVUFBVSxFQUFFLElBQUksQ0FBQyxvQkFBb0IsRUFBRTtZQUN2QyxTQUFTLEVBQUUsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDO1lBQzdDLFNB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TSxDQUFDLE1BQU0sQ0FBQyxTQUFTLEVBQUUsQ0FBQyxDQUFDO1FBQ3JGLE9BQU8sQ0FBQyxHQUFHLENBQUMseUNBQXlDLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxDQUFDLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFDbkYsT0FBTyxDQUFDLEdBQUcsQ0FBQyx5Q0FBeUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsWUFBWSxFQUFFLENBQUMsQ0FBQztRQUN4RixPQUFPLENBQUMsR0FBRyxDQUFDLDRDQUE0QyxDQUFDLENBQUM7UUFDMUQsT0FBTyxDQUFDLEdBQUcsQ0FBQywyQkFBMkIsQ0FBQyxDQUFDO1FBQ3pDLE9BQU8sQ0FBQyxHQUFHLENBQUMsMkNBQTJDLENBQUMsQ0FBQztRQUN6RCxPQUFPLENBQUMsR0FBRyxDQUFDLDhDQUE4QyxDQUFDLENBQUM7UUFDNUQsT0FBTyxDQUFDLEdBQUcsQ0FBQywyQ0FBMkMsQ0FBQyxDQUFDO1FBQ3pELE9BQU8sQ0FBQyxHQUFHLENBQUMsNkNBQTZDLENBQUMsQ0FBQztRQUMzRCxPQUFPLENBQUMsR0FBRyxDQUFDLGtCQUFrQixDQUFDLENBQUM7UUFDaEMsT0FBTyxDQUFDLEdBQUcsQ0FBQywyQ0FBMkMsQ0FBQyxDQUFDO1FBQ3pELE9BQU8sQ0FBQyxHQUFHLENBQUMscURBQXFELENBQUMsQ0FBQztRQUNuRSxPQUFPLENBQUMsR0FBRyxDQUFDLDhDQUE4QyxDQUFDLENBQUM7UUFDNUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxFQUFFLENBQUMsQ0FBQztJQUNsQixDQUFDO0NBQ0Y7QUE5bUJELGtEQThtQkMiLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIExvY2FsIERldmVsb3BtZW50IFN0YXJ0dXAgT3JjaGVzdHJhdG9yXG4gKiBNYW5hZ2VzIHRoZSBjb21wbGV0ZSBzdGFydHVwIHNlcXVlbmNlIGZvciB0aGUgbG9jYWwgZGV2ZWxvcG1lbnQgZW52aXJvbm1lbnRcbiAqL1xuXG5pbXBvcnQgeyBzcGF3biwgQ2hpbGRQcm9jZXNzIH0gZnJvbSAnY2hpbGRfcHJvY2Vzcyc7XG5pbXBvcnQgKiBhcyBmcyBmcm9tICdmcyc7XG5pbXBvcnQgKiBhcyBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IGF4aW9zIGZyb20gJ2F4aW9zJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgU0FNTG9jYWxNYW5hZ2VyIH0gZnJvbSAnLi9zYW0tbWFuYWdlcic7XG5pbXBvcnQgeyBUZXN0RGF0YVNlZWRlciB9IGZyb20gJy4vdGVzdC1kYXRhLXNlZWRlcic7XG5pbXBvcnQgeyBCdWlsZE1hbmFnZXIgfSBmcm9tICcuL2J1aWxkLW1hbmFnZXInO1xuXG5leHBvcnQgaW50ZXJmYWNlIFNlcnZpY2VDb25maWcge1xuICBuYW1lOiBzdHJpbmc7XG4gIGNvbW1hbmQ6IHN0cmluZztcbiAgYXJnczogc3RyaW5nW107XG4gIGN3ZD86IHN0cmluZztcbiAgZW52PzogUmVjb3JkPHN0cmluZywgc3RyaW5nPjtcbiAgaGVhbHRoQ2hlY2s6IHtcbiAgICB1cmw6IHN0cmluZztcbiAgICB0aW1lb3V0OiBudW1iZXI7XG4gICAgcmV0cmllczogbnVtYmVyO1xuICAgIGludGVydmFsOiBudW1iZXI7XG4gIH07XG4gIGRlcGVuZGVuY2llczogc3RyaW5nW107XG4gIGNyaXRpY2FsOiBib29sZWFuO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFN0YXJ0dXBTdGF0dXMge1xuICBwaGFzZTogJ2luaXRpYWxpemluZycgfCAnc3RhcnRpbmcnIHwgJ2hlYWx0aC1jaGVja2luZycgfCAncmVhZHknIHwgJ2ZhaWxlZCc7XG4gIHNlcnZpY2VzOiBSZWNvcmQ8c3RyaW5nLCBTZXJ2aWNlU3RhdHVzPjtcbiAgc3RhcnRUaW1lOiBEYXRlO1xuICByZWFkeVRpbWU/OiBEYXRlO1xuICBlcnJvcnM6IHN0cmluZ1tdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFNlcnZpY2VTdGF0dXMge1xuICBuYW1lOiBzdHJpbmc7XG4gIHN0YXR1czogJ3BlbmRpbmcnIHwgJ3N0YXJ0aW5nJyB8ICdydW5uaW5nJyB8ICdoZWFsdGh5JyB8ICdmYWlsZWQnIHwgJ3N0b3BwZWQnO1xuICBwaWQ/OiBudW1iZXI7XG4gIHN0YXJ0VGltZT86IERhdGU7XG4gIGhlYWx0aHlUaW1lPzogRGF0ZTtcbiAgZXJyb3I/OiBzdHJpbmc7XG4gIGRlcGVuZGVuY2llczogc3RyaW5nW107XG4gIGRlcGVuZGVuY2llc01ldDogYm9vbGVhbjtcbn1cblxuZXhwb3J0IGNsYXNzIFN0YXJ0dXBPcmNoZXN0cmF0b3Ige1xuICBwcml2YXRlIGxvZ2dlciA9IGNyZWF0ZUxvZ2dlcignc3RhcnR1cC1vcmNoZXN0cmF0b3InKTtcbiAgcHJpdmF0ZSBjb25maWcgPSBjb25maWdNYW5hZ2VyLmxvYWRDb25maWcoKTtcbiAgcHJpdmF0ZSBzZXJ2aWNlczogTWFwPHN0cmluZywgU2VydmljZUNvbmZpZz4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgcHJvY2Vzc2VzOiBNYXA8c3RyaW5nLCBDaGlsZFByb2Nlc3M+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXR1czogU3RhcnR1cFN0YXR1cztcbiAgcHJpdmF0ZSBzYW1NYW5hZ2VyOiBTQU1Mb2NhbE1hbmFnZXI7XG4gIHByaXZhdGUgdGVzdERhdGFTZWVkZXI6IFRlc3REYXRhU2VlZGVyO1xuICBwcml2YXRlIGJ1aWxkTWFuYWdlcjogQnVpbGRNYW5hZ2VyO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHRoaXMuc3RhdHVzID0ge1xuICAgICAgcGhhc2U6ICdpbml0aWFsaXppbmcnLFxuICAgICAgc2VydmljZXM6IHt9LFxuICAgICAgc3RhcnRUaW1lOiBuZXcgRGF0ZSgpLFxuICAgICAgZXJyb3JzOiBbXVxuICAgIH07XG5cbiAgICB0aGlzLnNhbU1hbmFnZXIgPSBuZXcgU0FNTG9jYWxNYW5hZ2VyKCk7XG4gICAgdGhpcy50ZXN0RGF0YVNlZWRlciA9IG5ldyBUZXN0RGF0YVNlZWRlcigpO1xuICAgIHRoaXMuYnVpbGRNYW5hZ2VyID0gbmV3IEJ1aWxkTWFuYWdlcih7XG4gICAgICByb290RGlyOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4nKSxcbiAgICAgIGxhbWJkYURpcnM6IHRoaXMuZ2V0TGFtYmRhRGlyZWN0b3JpZXMoKSxcbiAgICAgIG91dHB1dERpcjogcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uL2Rpc3QnKSxcbiAgICAgIHdhdGNoTW9kZTogZmFsc2VcbiAgICB9KTtcblxuICAgIHRoaXMuaW5pdGlhbGl6ZVNlcnZpY2VzKCk7XG4gIH1cblxuICBwcml2YXRlIGluaXRpYWxpemVTZXJ2aWNlcygpOiB2b2lkIHtcbiAgICAvLyBEZWZpbmUgc2VydmljZSBjb25maWd1cmF0aW9ucyB3aXRoIGRlcGVuZGVuY2llc1xuICAgIGNvbnN0IHNlcnZpY2VDb25maWdzOiBTZXJ2aWNlQ29uZmlnW10gPSBbXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdkb2NrZXItY29tcG9zZScsXG4gICAgICAgIGNvbW1hbmQ6ICdkb2NrZXItY29tcG9zZScsXG4gICAgICAgIGFyZ3M6IFsnLWYnLCAnZG9ja2VyLWNvbXBvc2UubG9jYWwueW1sJywgJ3VwJywgJy1kJ10sXG4gICAgICAgIGN3ZDogcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uJyksXG4gICAgICAgIGhlYWx0aENoZWNrOiB7XG4gICAgICAgICAgdXJsOiAnaHR0cDovL2xvY2FsaG9zdDo4MDAwLycsXG4gICAgICAgICAgdGltZW91dDogNTAwMCxcbiAgICAgICAgICByZXRyaWVzOiAxMixcbiAgICAgICAgICBpbnRlcnZhbDogNTAwMFxuICAgICAgICB9LFxuICAgICAgICBkZXBlbmRlbmNpZXM6IFtdLFxuICAgICAgICBjcml0aWNhbDogdHJ1ZVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ2R5bmFtb2RiLXNldHVwJyxcbiAgICAgICAgY29tbWFuZDogJ25vZGUnLFxuICAgICAgICBhcmdzOiBbJ3NjcmlwdHMvc2V0dXAtbG9jYWwtZHluYW1vZGIuanMnXSxcbiAgICAgICAgY3dkOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4nKSxcbiAgICAgICAgaGVhbHRoQ2hlY2s6IHtcbiAgICAgICAgICB1cmw6ICdodHRwOi8vbG9jYWxob3N0OjgwMDAvJyxcbiAgICAgICAgICB0aW1lb3V0OiAzMDAwLFxuICAgICAgICAgIHJldHJpZXM6IDUsXG4gICAgICAgICAgaW50ZXJ2YWw6IDIwMDBcbiAgICAgICAgfSxcbiAgICAgICAgZGVwZW5kZW5jaWVzOiBbJ2RvY2tlci1jb21wb3NlJ10sXG4gICAgICAgIGNyaXRpY2FsOiB0cnVlXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiAnbGFtYmRhLWJ1aWxkJyxcbiAgICAgICAgY29tbWFuZDogJ25wbScsXG4gICAgICAgIGFyZ3M6IFsncnVuJywgJ2J1aWxkOmxhbWJkYXMnXSxcbiAgICAgICAgY3dkOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4nKSxcbiAgICAgICAgaGVhbHRoQ2hlY2s6IHtcbiAgICAgICAgICB1cmw6ICdmaWxlOi8vY2hlY2stYnVpbGQtb3V0cHV0JyxcbiAgICAgICAgICB0aW1lb3V0OiAxMDAwLFxuICAgICAgICAgIHJldHJpZXM6IDEsXG4gICAgICAgICAgaW50ZXJ2YWw6IDEwMDBcbiAgICAgICAgfSxcbiAgICAgICAgZGVwZW5kZW5jaWVzOiBbJ2R5bmFtb2RiLXNldHVwJ10sXG4gICAgICAgIGNyaXRpY2FsOiB0cnVlXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiAnc2FtLWxvY2FsJyxcbiAgICAgICAgY29tbWFuZDogJ3NhbScsXG4gICAgICAgIGFyZ3M6IFtcbiAgICAgICAgICAnbG9jYWwnLCAnc3RhcnQtYXBpJyxcbiAgICAgICAgICAnLS10ZW1wbGF0ZS1maWxlJywgcGF0aC5qb2luKF9fZGlybmFtZSwgJ3RlbXBsYXRlLnlhbWwnKSxcbiAgICAgICAgICAnLS1wb3J0JywgdGhpcy5jb25maWcuc2VydmVyLnNhbVBvcnQudG9TdHJpbmcoKSxcbiAgICAgICAgICAnLS1ob3N0JywgJzAuMC4wLjAnLFxuICAgICAgICAgICctLWRvY2tlci1uZXR3b3JrJywgJ3RlbGVoZWFsdGgtbG9jYWwtbmV0d29yaydcbiAgICAgICAgXSxcbiAgICAgICAgY3dkOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4nKSxcbiAgICAgICAgZW52OiB7XG4gICAgICAgICAgRE9DS0VSX0hPU1Q6IHByb2Nlc3MuZW52LkRPQ0tFUl9IT1NUIHx8ICd1bml4Oi8vL3Zhci9ydW4vZG9ja2VyLnNvY2snXG4gICAgICAgIH0sXG4gICAgICAgIGhlYWx0aENoZWNrOiB7XG4gICAgICAgICAgdXJsOiBgaHR0cDovL2xvY2FsaG9zdDoke3RoaXMuY29uZmlnLnNlcnZlci5zYW1Qb3J0fS9waW5nYCxcbiAgICAgICAgICB0aW1lb3V0OiA1MDAwLFxuICAgICAgICAgIHJldHJpZXM6IDIwLFxuICAgICAgICAgIGludGVydmFsOiAzMDAwXG4gICAgICAgIH0sXG4gICAgICAgIGRlcGVuZGVuY2llczogWydsYW1iZGEtYnVpbGQnXSxcbiAgICAgICAgY3JpdGljYWw6IHRydWVcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdhcGktcHJveHknLFxuICAgICAgICBjb21tYW5kOiAnbnB4JyxcbiAgICAgICAgYXJnczogWyd0cy1ub2RlJywgJ3NyYy9sb2NhbC1kZXYvcHJveHktc2VydmVyLnRzJ10sXG4gICAgICAgIGN3ZDogcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uJyksXG4gICAgICAgIGVudjoge1xuICAgICAgICAgIE5PREVfRU5WOiAnbG9jYWwnLFxuICAgICAgICAgIExPR19MRVZFTDogJ2RlYnVnJ1xuICAgICAgICB9LFxuICAgICAgICBoZWFsdGhDaGVjazoge1xuICAgICAgICAgIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5zZXJ2ZXIucHJveHlQb3J0fS9oZWFsdGhgLFxuICAgICAgICAgIHRpbWVvdXQ6IDUwMDAsXG4gICAgICAgICAgcmV0cmllczogMTAsXG4gICAgICAgICAgaW50ZXJ2YWw6IDIwMDBcbiAgICAgICAgfSxcbiAgICAgICAgZGVwZW5kZW5jaWVzOiBbJ3NhbS1sb2NhbCddLFxuICAgICAgICBjcml0aWNhbDogdHJ1ZVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ3Rlc3QtZGF0YS1zZWVkaW5nJyxcbiAgICAgICAgY29tbWFuZDogJ25vZGUnLFxuICAgICAgICBhcmdzOiBbJ3NjcmlwdHMvc2VlZC10ZXN0LWRhdGEuanMnXSxcbiAgICAgICAgY3dkOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4nKSxcbiAgICAgICAgaGVhbHRoQ2hlY2s6IHtcbiAgICAgICAgICB1cmw6ICdpbnRlcm5hbDovL3Rlc3QtZGF0YS12YWxpZGF0aW9uJyxcbiAgICAgICAgICB0aW1lb3V0OiAxMDAwMCxcbiAgICAgICAgICByZXRyaWVzOiAzLFxuICAgICAgICAgIGludGVydmFsOiAyMDAwXG4gICAgICAgIH0sXG4gICAgICAgIGRlcGVuZGVuY2llczogWydhcGktcHJveHknXSxcbiAgICAgICAgY3JpdGljYWw6IGZhbHNlXG4gICAgICB9XG4gICAgXTtcblxuICAgIC8vIEluaXRpYWxpemUgc2VydmljZSBzdGF0dXNcbiAgICBzZXJ2aWNlQ29uZmlncy5mb3JFYWNoKGNvbmZpZyA9PiB7XG4gICAgICB0aGlzLnNlcnZpY2VzLnNldChjb25maWcubmFtZSwgY29uZmlnKTtcbiAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW2NvbmZpZy5uYW1lXSA9IHtcbiAgICAgICAgbmFtZTogY29uZmlnLm5hbWUsXG4gICAgICAgIHN0YXR1czogJ3BlbmRpbmcnLFxuICAgICAgICBkZXBlbmRlbmNpZXM6IGNvbmZpZy5kZXBlbmRlbmNpZXMsXG4gICAgICAgIGRlcGVuZGVuY2llc01ldDogY29uZmlnLmRlcGVuZGVuY2llcy5sZW5ndGggPT09IDBcbiAgICAgIH07XG4gICAgfSk7XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdTZXJ2aWNlcyBpbml0aWFsaXplZCcsIHtcbiAgICAgIHNlcnZpY2VDb3VudDogc2VydmljZUNvbmZpZ3MubGVuZ3RoLFxuICAgICAgY3JpdGljYWxTZXJ2aWNlczogc2VydmljZUNvbmZpZ3MuZmlsdGVyKHMgPT4gcy5jcml0aWNhbCkubGVuZ3RoXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGdldExhbWJkYURpcmVjdG9yaWVzKCk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCBsYW1iZGFzRGlyID0gcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uL2xhbWJkYXMnKTtcbiAgICBpZiAoIWZzLmV4aXN0c1N5bmMobGFtYmRhc0RpcikpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG5cbiAgICByZXR1cm4gZnMucmVhZGRpclN5bmMobGFtYmRhc0RpcilcbiAgICAgIC5maWx0ZXIoZGlyID0+IHtcbiAgICAgICAgY29uc3QgZnVsbFBhdGggPSBwYXRoLmpvaW4obGFtYmRhc0RpciwgZGlyKTtcbiAgICAgICAgcmV0dXJuIGZzLnN0YXRTeW5jKGZ1bGxQYXRoKS5pc0RpcmVjdG9yeSgpICYmIFxuICAgICAgICAgICAgICAgZnMuZXhpc3RzU3luYyhwYXRoLmpvaW4oZnVsbFBhdGgsICdwYWNrYWdlLmpzb24nKSk7XG4gICAgICB9KVxuICAgICAgLm1hcChkaXIgPT4gcGF0aC5qb2luKGxhbWJkYXNEaXIsIGRpcikpO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IHRoZSBjb21wbGV0ZSBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudFxuICAgKi9cbiAgYXN5bmMgc3RhcnQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU3RhcnRpbmcgbG9jYWwgZGV2ZWxvcG1lbnQgZW52aXJvbm1lbnQnKTtcbiAgICB0aGlzLnN0YXR1cy5waGFzZSA9ICdzdGFydGluZyc7XG5cbiAgICB0cnkge1xuICAgICAgLy8gQ2hlY2sgcHJlcmVxdWlzaXRlc1xuICAgICAgYXdhaXQgdGhpcy5jaGVja1ByZXJlcXVpc2l0ZXMoKTtcblxuICAgICAgLy8gQ3JlYXRlIG5lY2Vzc2FyeSBkaXJlY3Rvcmllc1xuICAgICAgYXdhaXQgdGhpcy5jcmVhdGVEaXJlY3RvcmllcygpO1xuXG4gICAgICAvLyBTdGFydCBzZXJ2aWNlcyBpbiBkZXBlbmRlbmN5IG9yZGVyXG4gICAgICBhd2FpdCB0aGlzLnN0YXJ0U2VydmljZXNJbk9yZGVyKCk7XG5cbiAgICAgIC8vIFBlcmZvcm0gaGVhbHRoIGNoZWNrc1xuICAgICAgYXdhaXQgdGhpcy5wZXJmb3JtSGVhbHRoQ2hlY2tzKCk7XG5cbiAgICAgIC8vIFNlZWQgdGVzdCBkYXRhIGlmIGNvbmZpZ3VyZWRcbiAgICAgIGlmICh0aGlzLmNvbmZpZy50ZXN0aW5nLmF1dG9WYWxpZGF0aW9uKSB7XG4gICAgICAgIGF3YWl0IHRoaXMuc2VlZFRlc3REYXRhKCk7XG4gICAgICB9XG5cbiAgICAgIHRoaXMuc3RhdHVzLnBoYXNlID0gJ3JlYWR5JztcbiAgICAgIHRoaXMuc3RhdHVzLnJlYWR5VGltZSA9IG5ldyBEYXRlKCk7XG5cbiAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ0xvY2FsIGRldmVsb3BtZW50IGVudmlyb25tZW50IHJlYWR5Jywge1xuICAgICAgICB0b3RhbFRpbWU6IHRoaXMuc3RhdHVzLnJlYWR5VGltZS5nZXRUaW1lKCkgLSB0aGlzLnN0YXR1cy5zdGFydFRpbWUuZ2V0VGltZSgpLFxuICAgICAgICBzZXJ2aWNlc1J1bm5pbmc6IE9iamVjdC52YWx1ZXModGhpcy5zdGF0dXMuc2VydmljZXMpLmZpbHRlcihzID0+IHMuc3RhdHVzID09PSAnaGVhbHRoeScpLmxlbmd0aFxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMuZGlzcGxheVJlYWR5TWVzc2FnZSgpO1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5zdGF0dXMucGhhc2UgPSAnZmFpbGVkJztcbiAgICAgIHRoaXMuc3RhdHVzLmVycm9ycy5wdXNoKGVycm9yLm1lc3NhZ2UpO1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ1N0YXJ0dXAgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTdG9wIGFsbCBzZXJ2aWNlc1xuICAgKi9cbiAgYXN5bmMgc3RvcCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdTdG9wcGluZyBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudCcpO1xuXG4gICAgY29uc3Qgc3RvcFByb21pc2VzOiBQcm9taXNlPHZvaWQ+W10gPSBbXTtcblxuICAgIC8vIFN0b3AgcHJvY2Vzc2VzIGluIHJldmVyc2UgZGVwZW5kZW5jeSBvcmRlclxuICAgIGNvbnN0IHNlcnZpY2VOYW1lcyA9IEFycmF5LmZyb20odGhpcy5zZXJ2aWNlcy5rZXlzKCkpLnJldmVyc2UoKTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IHNlcnZpY2VOYW1lIG9mIHNlcnZpY2VOYW1lcykge1xuICAgICAgY29uc3QgcHJvY2VzcyA9IHRoaXMucHJvY2Vzc2VzLmdldChzZXJ2aWNlTmFtZSk7XG4gICAgICBpZiAocHJvY2Vzcykge1xuICAgICAgICBzdG9wUHJvbWlzZXMucHVzaCh0aGlzLnN0b3BTZXJ2aWNlKHNlcnZpY2VOYW1lKSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgYXdhaXQgUHJvbWlzZS5hbGwoc3RvcFByb21pc2VzKTtcblxuICAgIC8vIFN0b3AgRG9ja2VyIHNlcnZpY2VzXG4gICAgYXdhaXQgdGhpcy5zdG9wRG9ja2VyU2VydmljZXMoKTtcblxuICAgIHRoaXMubG9nZ2VyLmluZm8oJ0xvY2FsIGRldmVsb3BtZW50IGVudmlyb25tZW50IHN0b3BwZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXN0YXJ0IHRoZSBlbnRpcmUgZW52aXJvbm1lbnRcbiAgICovXG4gIGFzeW5jIHJlc3RhcnQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnUmVzdGFydGluZyBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudCcpO1xuICAgIGF3YWl0IHRoaXMuc3RvcCgpO1xuICAgIGF3YWl0IG5ldyBQcm9taXNlKHJlc29sdmUgPT4gc2V0VGltZW91dChyZXNvbHZlLCAzMDAwKSk7IC8vIFdhaXQgMyBzZWNvbmRzXG4gICAgYXdhaXQgdGhpcy5zdGFydCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjdXJyZW50IHN0YXR1c1xuICAgKi9cbiAgZ2V0U3RhdHVzKCk6IFN0YXJ0dXBTdGF0dXMge1xuICAgIHJldHVybiB7IC4uLnRoaXMuc3RhdHVzIH07XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrUHJlcmVxdWlzaXRlcygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdDaGVja2luZyBwcmVyZXF1aXNpdGVzJyk7XG5cbiAgICBjb25zdCByZXF1aXJlbWVudHMgPSBbXG4gICAgICB7IG5hbWU6ICdEb2NrZXInLCBjb21tYW5kOiAnZG9ja2VyJywgYXJnczogWyctLXZlcnNpb24nXSB9LFxuICAgICAgeyBuYW1lOiAnRG9ja2VyIENvbXBvc2UnLCBjb21tYW5kOiAnZG9ja2VyLWNvbXBvc2UnLCBhcmdzOiBbJy0tdmVyc2lvbiddIH0sXG4gICAgICB7IG5hbWU6ICdOb2RlLmpzJywgY29tbWFuZDogJ25vZGUnLCBhcmdzOiBbJy0tdmVyc2lvbiddIH0sXG4gICAgICB7IG5hbWU6ICducG0nLCBjb21tYW5kOiAnbnBtJywgYXJnczogWyctLXZlcnNpb24nXSB9LFxuICAgICAgeyBuYW1lOiAnQVdTIFNBTSBDTEknLCBjb21tYW5kOiAnc2FtJywgYXJnczogWyctLXZlcnNpb24nXSB9XG4gICAgXTtcblxuICAgIGZvciAoY29uc3QgcmVxIG9mIHJlcXVpcmVtZW50cykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgdGhpcy5leGVjdXRlQ29tbWFuZChyZXEuY29tbWFuZCwgcmVxLmFyZ3MsIHsgdGltZW91dDogNTAwMCB9KTtcbiAgICAgICAgdGhpcy5sb2dnZXIuZGVidWcoYCR7cmVxLm5hbWV9IGlzIGF2YWlsYWJsZWApO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGAke3JlcS5uYW1lfSBpcyBub3QgaW5zdGFsbGVkIG9yIG5vdCBhdmFpbGFibGUgaW4gUEFUSGApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMubG9nZ2VyLmluZm8oJ0FsbCBwcmVyZXF1aXNpdGVzIHNhdGlzZmllZCcpO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBjcmVhdGVEaXJlY3RvcmllcygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBkaXJlY3RvcmllcyA9IFtcbiAgICAgICdkb2NrZXIvZHluYW1vZGInLFxuICAgICAgJ2xvZ3MnLFxuICAgICAgJ3Rlc3QtbG9ncycsXG4gICAgICAnZGlzdCdcbiAgICBdO1xuXG4gICAgY29uc3QgcHJvamVjdFJvb3QgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4nKTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IGRpciBvZiBkaXJlY3Rvcmllcykge1xuICAgICAgY29uc3QgZnVsbFBhdGggPSBwYXRoLmpvaW4ocHJvamVjdFJvb3QsIGRpcik7XG4gICAgICBpZiAoIWZzLmV4aXN0c1N5bmMoZnVsbFBhdGgpKSB7XG4gICAgICAgIGZzLm1rZGlyU3luYyhmdWxsUGF0aCwgeyByZWN1cnNpdmU6IHRydWUgfSk7XG4gICAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGBDcmVhdGVkIGRpcmVjdG9yeTogJHtkaXJ9YCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzdGFydFNlcnZpY2VzSW5PcmRlcigpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBzdGFydGVkU2VydmljZXMgPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgICBjb25zdCBtYXhJdGVyYXRpb25zID0gdGhpcy5zZXJ2aWNlcy5zaXplICogMjsgLy8gUHJldmVudCBpbmZpbml0ZSBsb29wc1xuICAgIGxldCBpdGVyYXRpb24gPSAwO1xuXG4gICAgd2hpbGUgKHN0YXJ0ZWRTZXJ2aWNlcy5zaXplIDwgdGhpcy5zZXJ2aWNlcy5zaXplICYmIGl0ZXJhdGlvbiA8IG1heEl0ZXJhdGlvbnMpIHtcbiAgICAgIGl0ZXJhdGlvbisrO1xuICAgICAgbGV0IHNlcnZpY2VzU3RhcnRlZFRoaXNJdGVyYXRpb24gPSAwO1xuXG4gICAgICBmb3IgKGNvbnN0IFtzZXJ2aWNlTmFtZSwgc2VydmljZUNvbmZpZ10gb2YgdGhpcy5zZXJ2aWNlcykge1xuICAgICAgICBpZiAoc3RhcnRlZFNlcnZpY2VzLmhhcyhzZXJ2aWNlTmFtZSkpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENoZWNrIGlmIGRlcGVuZGVuY2llcyBhcmUgbWV0XG4gICAgICAgIGNvbnN0IGRlcGVuZGVuY2llc01ldCA9IHNlcnZpY2VDb25maWcuZGVwZW5kZW5jaWVzLmV2ZXJ5KGRlcCA9PiBcbiAgICAgICAgICBzdGFydGVkU2VydmljZXMuaGFzKGRlcCkgJiYgXG4gICAgICAgICAgdGhpcy5zdGF0dXMuc2VydmljZXNbZGVwXS5zdGF0dXMgPT09ICdoZWFsdGh5J1xuICAgICAgICApO1xuXG4gICAgICAgIGlmICghZGVwZW5kZW5jaWVzTWV0KSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cblxuICAgICAgICB0aGlzLmxvZ2dlci5pbmZvKGBTdGFydGluZyBzZXJ2aWNlOiAke3NlcnZpY2VOYW1lfWApO1xuICAgICAgICBhd2FpdCB0aGlzLnN0YXJ0U2VydmljZShzZXJ2aWNlTmFtZSwgc2VydmljZUNvbmZpZyk7XG4gICAgICAgIHN0YXJ0ZWRTZXJ2aWNlcy5hZGQoc2VydmljZU5hbWUpO1xuICAgICAgICBzZXJ2aWNlc1N0YXJ0ZWRUaGlzSXRlcmF0aW9uKys7XG4gICAgICB9XG5cbiAgICAgIGlmIChzZXJ2aWNlc1N0YXJ0ZWRUaGlzSXRlcmF0aW9uID09PSAwKSB7XG4gICAgICAgIC8vIE5vIHNlcnZpY2VzIHN0YXJ0ZWQgdGhpcyBpdGVyYXRpb24gLSBjaGVjayBmb3IgY2lyY3VsYXIgZGVwZW5kZW5jaWVzIG9yIGZhaWx1cmVzXG4gICAgICAgIGNvbnN0IHBlbmRpbmdTZXJ2aWNlcyA9IEFycmF5LmZyb20odGhpcy5zZXJ2aWNlcy5rZXlzKCkpXG4gICAgICAgICAgLmZpbHRlcihuYW1lID0+ICFzdGFydGVkU2VydmljZXMuaGFzKG5hbWUpKTtcbiAgICAgICAgXG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5hYmxlIHRvIHN0YXJ0IHNlcnZpY2VzIGR1ZSB0byB1bm1ldCBkZXBlbmRlbmNpZXM6ICR7cGVuZGluZ1NlcnZpY2VzLmpvaW4oJywgJyl9YCk7XG4gICAgICB9XG5cbiAgICAgIC8vIFNtYWxsIGRlbGF5IGJldHdlZW4gaXRlcmF0aW9uc1xuICAgICAgYXdhaXQgbmV3IFByb21pc2UocmVzb2x2ZSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIDEwMDApKTtcbiAgICB9XG5cbiAgICBpZiAoaXRlcmF0aW9uID49IG1heEl0ZXJhdGlvbnMpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTWF4aW11bSBpdGVyYXRpb25zIHJlYWNoZWQgd2hpbGUgc3RhcnRpbmcgc2VydmljZXMnKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHN0YXJ0U2VydmljZShzZXJ2aWNlTmFtZTogc3RyaW5nLCBzZXJ2aWNlQ29uZmlnOiBTZXJ2aWNlQ29uZmlnKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLnN0YXR1cyA9ICdzdGFydGluZyc7XG4gICAgdGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLnN0YXJ0VGltZSA9IG5ldyBEYXRlKCk7XG5cbiAgICB0cnkge1xuICAgICAgaWYgKHNlcnZpY2VOYW1lID09PSAnbGFtYmRhLWJ1aWxkJykge1xuICAgICAgICAvLyBTcGVjaWFsIGhhbmRsaW5nIGZvciBidWlsZCBwcm9jZXNzXG4gICAgICAgIGF3YWl0IHRoaXMuYnVpbGRMYW1iZGFzKCk7XG4gICAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5zdGF0dXMgPSAncnVubmluZyc7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgaWYgKHNlcnZpY2VOYW1lID09PSAndGVzdC1kYXRhLXNlZWRpbmcnKSB7XG4gICAgICAgIC8vIFNwZWNpYWwgaGFuZGxpbmcgZm9yIHRlc3QgZGF0YSBzZWVkaW5nXG4gICAgICAgIGF3YWl0IHRoaXMuc2VlZFRlc3REYXRhKCk7XG4gICAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5zdGF0dXMgPSAncnVubmluZyc7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgLy8gU3RhcnQgdGhlIHByb2Nlc3NcbiAgICAgIGNvbnN0IHByb2Nlc3MgPSBzcGF3bihzZXJ2aWNlQ29uZmlnLmNvbW1hbmQsIHNlcnZpY2VDb25maWcuYXJncywge1xuICAgICAgICBjd2Q6IHNlcnZpY2VDb25maWcuY3dkIHx8IHByb2Nlc3MuY3dkKCksXG4gICAgICAgIGVudjogeyAuLi5wcm9jZXNzLmVudiwgLi4uc2VydmljZUNvbmZpZy5lbnYgfSxcbiAgICAgICAgc3RkaW86IFsncGlwZScsICdwaXBlJywgJ3BpcGUnXSxcbiAgICAgICAgZGV0YWNoZWQ6IGZhbHNlXG4gICAgICB9KTtcblxuICAgICAgdGhpcy5wcm9jZXNzZXMuc2V0KHNlcnZpY2VOYW1lLCBwcm9jZXNzKTtcbiAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5waWQgPSBwcm9jZXNzLnBpZDtcblxuICAgICAgLy8gSGFuZGxlIHByb2Nlc3Mgb3V0cHV0XG4gICAgICBwcm9jZXNzLnN0ZG91dD8ub24oJ2RhdGEnLCAoZGF0YTogQnVmZmVyKSA9PiB7XG4gICAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGAke3NlcnZpY2VOYW1lfSBzdGRvdXRgLCB7IG91dHB1dDogZGF0YS50b1N0cmluZygpLnRyaW0oKSB9KTtcbiAgICAgIH0pO1xuXG4gICAgICBwcm9jZXNzLnN0ZGVycj8ub24oJ2RhdGEnLCAoZGF0YTogQnVmZmVyKSA9PiB7XG4gICAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGAke3NlcnZpY2VOYW1lfSBzdGRlcnJgLCB7IG91dHB1dDogZGF0YS50b1N0cmluZygpLnRyaW0oKSB9KTtcbiAgICAgIH0pO1xuXG4gICAgICBwcm9jZXNzLm9uKCdlcnJvcicsIChlcnJvcikgPT4ge1xuICAgICAgICB0aGlzLmxvZ2dlci5lcnJvcihgJHtzZXJ2aWNlTmFtZX0gcHJvY2VzcyBlcnJvcmAsIHt9LCBlcnJvcik7XG4gICAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5zdGF0dXMgPSAnZmFpbGVkJztcbiAgICAgICAgdGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLmVycm9yID0gZXJyb3IubWVzc2FnZTtcbiAgICAgIH0pO1xuXG4gICAgICBwcm9jZXNzLm9uKCdleGl0JywgKGNvZGUsIHNpZ25hbCkgPT4ge1xuICAgICAgICB0aGlzLmxvZ2dlci5pbmZvKGAke3NlcnZpY2VOYW1lfSBwcm9jZXNzIGV4aXRlZGAsIHsgY29kZSwgc2lnbmFsIH0pO1xuICAgICAgICBpZiAodGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLnN0YXR1cyA9PT0gJ3J1bm5pbmcnIHx8IFxuICAgICAgICAgICAgdGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLnN0YXR1cyA9PT0gJ2hlYWx0aHknKSB7XG4gICAgICAgICAgdGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLnN0YXR1cyA9ICdzdG9wcGVkJztcbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5zdGF0dXMgPSAncnVubmluZyc7XG5cbiAgICAgIC8vIFdhaXQgYSBtb21lbnQgZm9yIHRoZSBwcm9jZXNzIHRvIHN0YWJpbGl6ZVxuICAgICAgYXdhaXQgbmV3IFByb21pc2UocmVzb2x2ZSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIDIwMDApKTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5zdGF0dXMgPSAnZmFpbGVkJztcbiAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5lcnJvciA9IGVycm9yLm1lc3NhZ2U7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHBlcmZvcm1IZWFsdGhDaGVja3MoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnUGVyZm9ybWluZyBoZWFsdGggY2hlY2tzJyk7XG4gICAgdGhpcy5zdGF0dXMucGhhc2UgPSAnaGVhbHRoLWNoZWNraW5nJztcblxuICAgIGNvbnN0IGhlYWx0aENoZWNrUHJvbWlzZXMgPSBBcnJheS5mcm9tKHRoaXMuc2VydmljZXMuZW50cmllcygpKS5tYXAoXG4gICAgICAoW3NlcnZpY2VOYW1lLCBzZXJ2aWNlQ29uZmlnXSkgPT4gdGhpcy5wZXJmb3JtU2VydmljZUhlYWx0aENoZWNrKHNlcnZpY2VOYW1lLCBzZXJ2aWNlQ29uZmlnKVxuICAgICk7XG5cbiAgICBjb25zdCByZXN1bHRzID0gYXdhaXQgUHJvbWlzZS5hbGxTZXR0bGVkKGhlYWx0aENoZWNrUHJvbWlzZXMpO1xuICAgIFxuICAgIGNvbnN0IGZhaWxlZEhlYWx0aENoZWNrcyA9IHJlc3VsdHNcbiAgICAgIC5tYXAoKHJlc3VsdCwgaW5kZXgpID0+ICh7IHJlc3VsdCwgc2VydmljZU5hbWU6IEFycmF5LmZyb20odGhpcy5zZXJ2aWNlcy5rZXlzKCkpW2luZGV4XSB9KSlcbiAgICAgIC5maWx0ZXIoKHsgcmVzdWx0IH0pID0+IHJlc3VsdC5zdGF0dXMgPT09ICdyZWplY3RlZCcpXG4gICAgICAubWFwKCh7IHNlcnZpY2VOYW1lIH0pID0+IHNlcnZpY2VOYW1lKTtcblxuICAgIGlmIChmYWlsZWRIZWFsdGhDaGVja3MubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3QgY3JpdGljYWxGYWlsdXJlcyA9IGZhaWxlZEhlYWx0aENoZWNrcy5maWx0ZXIoc2VydmljZU5hbWUgPT4gXG4gICAgICAgIHRoaXMuc2VydmljZXMuZ2V0KHNlcnZpY2VOYW1lKT8uY3JpdGljYWxcbiAgICAgICk7XG5cbiAgICAgIGlmIChjcml0aWNhbEZhaWx1cmVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBDcml0aWNhbCBzZXJ2aWNlcyBmYWlsZWQgaGVhbHRoIGNoZWNrczogJHtjcml0aWNhbEZhaWx1cmVzLmpvaW4oJywgJyl9YCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLmxvZ2dlci53YXJuKCdOb24tY3JpdGljYWwgc2VydmljZXMgZmFpbGVkIGhlYWx0aCBjaGVja3MnLCB7XG4gICAgICAgICAgZmFpbGVkU2VydmljZXM6IGZhaWxlZEhlYWx0aENoZWNrc1xuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHBlcmZvcm1TZXJ2aWNlSGVhbHRoQ2hlY2soc2VydmljZU5hbWU6IHN0cmluZywgc2VydmljZUNvbmZpZzogU2VydmljZUNvbmZpZyk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IHsgaGVhbHRoQ2hlY2sgfSA9IHNlcnZpY2VDb25maWc7XG4gICAgbGV0IGF0dGVtcHQgPSAwO1xuXG4gICAgd2hpbGUgKGF0dGVtcHQgPCBoZWFsdGhDaGVjay5yZXRyaWVzKSB7XG4gICAgICBhdHRlbXB0Kys7XG4gICAgICBcbiAgICAgIHRyeSB7XG4gICAgICAgIGlmIChoZWFsdGhDaGVjay51cmwuc3RhcnRzV2l0aCgnaHR0cCcpKSB7XG4gICAgICAgICAgYXdhaXQgYXhpb3MuZ2V0KGhlYWx0aENoZWNrLnVybCwgeyB0aW1lb3V0OiBoZWFsdGhDaGVjay50aW1lb3V0IH0pO1xuICAgICAgICB9IGVsc2UgaWYgKGhlYWx0aENoZWNrLnVybCA9PT0gJ2ZpbGU6Ly9jaGVjay1idWlsZC1vdXRwdXQnKSB7XG4gICAgICAgICAgYXdhaXQgdGhpcy5jaGVja0J1aWxkT3V0cHV0KCk7XG4gICAgICAgIH0gZWxzZSBpZiAoaGVhbHRoQ2hlY2sudXJsID09PSAnaW50ZXJuYWw6Ly90ZXN0LWRhdGEtdmFsaWRhdGlvbicpIHtcbiAgICAgICAgICBhd2FpdCB0aGlzLnZhbGlkYXRlVGVzdERhdGEoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5zdGF0dXMgPSAnaGVhbHRoeSc7XG4gICAgICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5oZWFsdGh5VGltZSA9IG5ldyBEYXRlKCk7XG4gICAgICAgIFxuICAgICAgICB0aGlzLmxvZ2dlci5pbmZvKGBIZWFsdGggY2hlY2sgcGFzc2VkIGZvciAke3NlcnZpY2VOYW1lfWAsIHsgYXR0ZW1wdCB9KTtcbiAgICAgICAgcmV0dXJuO1xuXG4gICAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICAgIHRoaXMubG9nZ2VyLmRlYnVnKGBIZWFsdGggY2hlY2sgZmFpbGVkIGZvciAke3NlcnZpY2VOYW1lfWAsIHtcbiAgICAgICAgICBhdHRlbXB0LFxuICAgICAgICAgIG1heEF0dGVtcHRzOiBoZWFsdGhDaGVjay5yZXRyaWVzLFxuICAgICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICAgIH0pO1xuXG4gICAgICAgIGlmIChhdHRlbXB0IDwgaGVhbHRoQ2hlY2sucmV0cmllcykge1xuICAgICAgICAgIGF3YWl0IG5ldyBQcm9taXNlKHJlc29sdmUgPT4gc2V0VGltZW91dChyZXNvbHZlLCBoZWFsdGhDaGVjay5pbnRlcnZhbCkpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5zdGF0dXMuc2VydmljZXNbc2VydmljZU5hbWVdLnN0YXR1cyA9ICdmYWlsZWQnO1xuICAgIHRoaXMuc3RhdHVzLnNlcnZpY2VzW3NlcnZpY2VOYW1lXS5lcnJvciA9IGBIZWFsdGggY2hlY2sgZmFpbGVkIGFmdGVyICR7aGVhbHRoQ2hlY2sucmV0cmllc30gYXR0ZW1wdHNgO1xuICAgIHRocm93IG5ldyBFcnJvcihgSGVhbHRoIGNoZWNrIGZhaWxlZCBmb3IgJHtzZXJ2aWNlTmFtZX1gKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgYnVpbGRMYW1iZGFzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ0J1aWxkaW5nIExhbWJkYSBmdW5jdGlvbnMnKTtcbiAgICBjb25zdCByZXN1bHRzID0gYXdhaXQgdGhpcy5idWlsZE1hbmFnZXIuYnVpbGRBbGwoKTtcbiAgICBcbiAgICBjb25zdCBmYWlsZWRCdWlsZHMgPSByZXN1bHRzLmZpbHRlcihyID0+ICFyLnN1Y2Nlc3MpO1xuICAgIGlmIChmYWlsZWRCdWlsZHMubGVuZ3RoID4gMCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBMYW1iZGEgYnVpbGQgZmFpbGVkOiAke2ZhaWxlZEJ1aWxkcy5tYXAociA9PiByLmZ1bmN0aW9uTmFtZSkuam9pbignLCAnKX1gKTtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdMYW1iZGEgZnVuY3Rpb25zIGJ1aWx0IHN1Y2Nlc3NmdWxseScsIHtcbiAgICAgIGZ1bmN0aW9uc0J1aWx0OiByZXN1bHRzLmxlbmd0aFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBjaGVja0J1aWxkT3V0cHV0KCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IGRpc3REaXIgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vZGlzdCcpO1xuICAgIGlmICghZnMuZXhpc3RzU3luYyhkaXN0RGlyKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdCdWlsZCBvdXRwdXQgZGlyZWN0b3J5IG5vdCBmb3VuZCcpO1xuICAgIH1cblxuICAgIGNvbnN0IGJ1aWxkRmlsZXMgPSBmcy5yZWFkZGlyU3luYyhkaXN0RGlyKTtcbiAgICBpZiAoYnVpbGRGaWxlcy5sZW5ndGggPT09IDApIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTm8gYnVpbGQgb3V0cHV0IGZpbGVzIGZvdW5kJyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzZWVkVGVzdERhdGEoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgaWYgKCF0aGlzLmNvbmZpZy50ZXN0aW5nLmF1dG9WYWxpZGF0aW9uKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU2VlZGluZyB0ZXN0IGRhdGEnKTtcbiAgICBhd2FpdCB0aGlzLnRlc3REYXRhU2VlZGVyLnNlZWREYXRhKHRoaXMuY29uZmlnLnRlc3RpbmcudGVzdERhdGFTZXQpO1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ1Rlc3QgZGF0YSBzZWVkZWQgc3VjY2Vzc2Z1bGx5Jyk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHZhbGlkYXRlVGVzdERhdGEoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy50ZXN0RGF0YVNlZWRlci52YWxpZGF0ZURhdGEoKTtcbiAgICBpZiAoIXJlc3VsdC52YWxpZCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBUZXN0IGRhdGEgdmFsaWRhdGlvbiBmYWlsZWQ6ICR7cmVzdWx0LmVycm9ycz8uam9pbignLCAnKX1gKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHN0b3BTZXJ2aWNlKHNlcnZpY2VOYW1lOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBwcm9jZXNzID0gdGhpcy5wcm9jZXNzZXMuZ2V0KHNlcnZpY2VOYW1lKTtcbiAgICBpZiAoIXByb2Nlc3MpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKGBTdG9wcGluZyBzZXJ2aWNlOiAke3NlcnZpY2VOYW1lfWApO1xuXG4gICAgcmV0dXJuIG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiB7XG4gICAgICBwcm9jZXNzLm9uKCdleGl0JywgKCkgPT4ge1xuICAgICAgICB0aGlzLnByb2Nlc3Nlcy5kZWxldGUoc2VydmljZU5hbWUpO1xuICAgICAgICB0aGlzLnN0YXR1cy5zZXJ2aWNlc1tzZXJ2aWNlTmFtZV0uc3RhdHVzID0gJ3N0b3BwZWQnO1xuICAgICAgICByZXNvbHZlKCk7XG4gICAgICB9KTtcblxuICAgICAgLy8gVHJ5IGdyYWNlZnVsIHNodXRkb3duIGZpcnN0XG4gICAgICBwcm9jZXNzLmtpbGwoJ1NJR1RFUk0nKTtcblxuICAgICAgLy8gRm9yY2Uga2lsbCBhZnRlciAxMCBzZWNvbmRzXG4gICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgaWYgKCFwcm9jZXNzLmtpbGxlZCkge1xuICAgICAgICAgIHByb2Nlc3Mua2lsbCgnU0lHS0lMTCcpO1xuICAgICAgICB9XG4gICAgICB9LCAxMDAwMCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHN0b3BEb2NrZXJTZXJ2aWNlcygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgdGhpcy5leGVjdXRlQ29tbWFuZCgnZG9ja2VyLWNvbXBvc2UnLCBbXG4gICAgICAgICctZicsICdkb2NrZXItY29tcG9zZS5sb2NhbC55bWwnLCAnZG93bicsICctLXJlbW92ZS1vcnBoYW5zJ1xuICAgICAgXSwge1xuICAgICAgICBjd2Q6IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLicpLFxuICAgICAgICB0aW1lb3V0OiAzMDAwMFxuICAgICAgfSk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHRoaXMubG9nZ2VyLndhcm4oJ0ZhaWxlZCB0byBzdG9wIERvY2tlciBzZXJ2aWNlcycsIHt9LCBlcnJvcik7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBleGVjdXRlQ29tbWFuZChcbiAgICBjb21tYW5kOiBzdHJpbmcsIFxuICAgIGFyZ3M6IHN0cmluZ1tdLCBcbiAgICBvcHRpb25zOiB7IGN3ZD86IHN0cmluZzsgdGltZW91dD86IG51bWJlciB9ID0ge31cbiAgKTogUHJvbWlzZTxzdHJpbmc+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHJlc29sdmUsIHJlamVjdCkgPT4ge1xuICAgICAgY29uc3QgcHJvY2VzcyA9IHNwYXduKGNvbW1hbmQsIGFyZ3MsIHtcbiAgICAgICAgY3dkOiBvcHRpb25zLmN3ZCB8fCBwcm9jZXNzLmN3ZCgpLFxuICAgICAgICBzdGRpbzogWydwaXBlJywgJ3BpcGUnLCAncGlwZSddXG4gICAgICB9KTtcblxuICAgICAgbGV0IHN0ZG91dCA9ICcnO1xuICAgICAgbGV0IHN0ZGVyciA9ICcnO1xuXG4gICAgICBwcm9jZXNzLnN0ZG91dD8ub24oJ2RhdGEnLCAoZGF0YTogQnVmZmVyKSA9PiB7XG4gICAgICAgIHN0ZG91dCArPSBkYXRhLnRvU3RyaW5nKCk7XG4gICAgICB9KTtcblxuICAgICAgcHJvY2Vzcy5zdGRlcnI/Lm9uKCdkYXRhJywgKGRhdGE6IEJ1ZmZlcikgPT4ge1xuICAgICAgICBzdGRlcnIgKz0gZGF0YS50b1N0cmluZygpO1xuICAgICAgfSk7XG5cbiAgICAgIHByb2Nlc3Mub24oJ2Vycm9yJywgcmVqZWN0KTtcblxuICAgICAgcHJvY2Vzcy5vbignZXhpdCcsIChjb2RlKSA9PiB7XG4gICAgICAgIGlmIChjb2RlID09PSAwKSB7XG4gICAgICAgICAgcmVzb2x2ZShzdGRvdXQpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHJlamVjdChuZXcgRXJyb3IoYENvbW1hbmQgZmFpbGVkIHdpdGggY29kZSAke2NvZGV9OiAke3N0ZGVycn1gKSk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICBpZiAob3B0aW9ucy50aW1lb3V0KSB7XG4gICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgIHByb2Nlc3Mua2lsbCgnU0lHS0lMTCcpO1xuICAgICAgICAgIHJlamVjdChuZXcgRXJyb3IoJ0NvbW1hbmQgdGltZW91dCcpKTtcbiAgICAgICAgfSwgb3B0aW9ucy50aW1lb3V0KTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgZGlzcGxheVJlYWR5TWVzc2FnZSgpOiB2b2lkIHtcbiAgICBjb25zdCB0b3RhbFRpbWUgPSB0aGlzLnN0YXR1cy5yZWFkeVRpbWUhLmdldFRpbWUoKSAtIHRoaXMuc3RhdHVzLnN0YXJ0VGltZS5nZXRUaW1lKCk7XG4gICAgY29uc3QgaGVhbHRoeVNlcnZpY2VzID0gT2JqZWN0LnZhbHVlcyh0aGlzLnN0YXR1cy5zZXJ2aWNlcykuZmlsdGVyKHMgPT4gcy5zdGF0dXMgPT09ICdoZWFsdGh5Jyk7XG5cbiAgICBjb25zb2xlLmxvZygnXFxu8J+OiSBMb2NhbCBEZXZlbG9wbWVudCBFbnZpcm9ubWVudCBSZWFkeSEnKTtcbiAgICBjb25zb2xlLmxvZyhg4o+x77iPICBUb3RhbCBzdGFydHVwIHRpbWU6ICR7TWF0aC5yb3VuZCh0b3RhbFRpbWUgLyAxMDAwKX1zYCk7XG4gICAgY29uc29sZS5sb2coYOKchSBTZXJ2aWNlcyBydW5uaW5nOiAke2hlYWx0aHlTZXJ2aWNlcy5sZW5ndGh9LyR7T2JqZWN0LmtleXModGhpcy5zdGF0dXMuc2VydmljZXMpLmxlbmd0aH1gKTtcbiAgICBjb25zb2xlLmxvZygnXFxu8J+TiyBTZXJ2aWNlIFVSTHM6Jyk7XG4gICAgY29uc29sZS5sb2coYCAgIEFQSSBFeHBsb3JlcjogICAgIGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5zZXJ2ZXIuYXBpRXhwbG9yZXJQb3J0fWApO1xuICAgIGNvbnNvbGUubG9nKGAgICBBUEkgUHJveHk6ICAgICAgICBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLnByb3h5UG9ydH1gKTtcbiAgICBjb25zb2xlLmxvZyhgICAgU0FNIExvY2FsOiAgICAgICAgaHR0cDovL2xvY2FsaG9zdDoke3RoaXMuY29uZmlnLnNlcnZlci5zYW1Qb3J0fWApO1xuICAgIGNvbnNvbGUubG9nKGAgICBEeW5hbW9EQiBMb2NhbDogICBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLmR5bmFtb2RiUG9ydH1gKTtcbiAgICBjb25zb2xlLmxvZyhgICAgRHluYW1vREIgQWRtaW46ICAgaHR0cDovL2xvY2FsaG9zdDo4MDAxYCk7XG4gICAgY29uc29sZS5sb2coJ1xcbvCflKcgTWFuYWdlbWVudCBDb21tYW5kczonKTtcbiAgICBjb25zb2xlLmxvZygnICAgU3RvcCBlbnZpcm9ubWVudDogICAgIG5wbSBydW4gZGV2OnN0b3AnKTtcbiAgICBjb25zb2xlLmxvZygnICAgUmVzdGFydCBlbnZpcm9ubWVudDogIG5wbSBydW4gZGV2OnJlc3RhcnQnKTtcbiAgICBjb25zb2xlLmxvZygnICAgVmlldyBsb2dzOiAgICAgICAgICAgIG5wbSBydW4gZGV2OmxvZ3MnKTtcbiAgICBjb25zb2xlLmxvZygnICAgU2VydmljZSBzdGF0dXM6ICAgICAgIG5wbSBydW4gZGV2OnN0YXR1cycpO1xuICAgIGNvbnNvbGUubG9nKCdcXG7wn5OKIE5leHQgU3RlcHM6Jyk7XG4gICAgY29uc29sZS5sb2coJyAgIDEuIE9wZW4gQVBJIEV4cGxvcmVyIHRvIHRlc3QgZW5kcG9pbnRzJyk7XG4gICAgY29uc29sZS5sb2coJyAgIDIuIENoZWNrIHNlcnZpY2UgaGVhbHRoIGF0IHByb3h5L2hlYWx0aCBlbmRwb2ludCcpO1xuICAgIGNvbnNvbGUubG9nKCcgICAzLiBTdGFydCBkZXZlbG9waW5nIHdpdGggaG90LXN3YXAgZW5hYmxlZCcpO1xuICAgIGNvbnNvbGUubG9nKCcnKTtcbiAgfVxufSJdfQ==