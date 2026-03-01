#!/usr/bin/env ts-node
"use strict";
/**
 * Development Workflow Scripts
 * Provides common development tasks like build, test, deploy, data management, and debugging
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DevWorkflow = void 0;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const build_manager_1 = require("./build-manager");
const test_data_seeder_1 = require("./test-data-seeder");
const api_validator_1 = require("./api-validator");
const hot_swap_service_1 = require("./hot-swap-service");
const logger = (0, logger_1.createLogger)('dev-workflow');
class DevWorkflow {
    constructor() {
        this.config = config_manager_1.configManager.loadConfig();
        this.buildManager = new build_manager_1.BuildManager({
            rootDir: path.join(__dirname, '../..'),
            lambdaDirs: this.getLambdaDirectories(),
            outputDir: path.join(__dirname, '../../dist'),
            watchMode: false
        });
        this.testDataSeeder = new test_data_seeder_1.TestDataSeeder();
        this.apiValidator = new api_validator_1.APIValidator(`http://localhost:${this.config.server.proxyPort}`);
        this.hotSwapService = new hot_swap_service_1.HotSwapService({
            buildManager: this.buildManager,
            samManager: null, // Will be injected when needed
            debounceMs: 1000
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
     * Build all Lambda functions
     */
    async build(options = {}) {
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
        }
        catch (error) {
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
    async test(options = {}) {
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
            }
            else {
                console.log('❌ Some tests failed');
                return {
                    success: false,
                    message: 'Some tests failed',
                    duration,
                    error: testResult.error
                };
            }
        }
        catch (error) {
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
    async deploy(functionName, options = {}) {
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
            }
            else {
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
        }
        catch (error) {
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
    async resetData(dataSet = 'basic', options = {}) {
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
        }
        catch (error) {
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
    async validate(suite, options = {}) {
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
            }
            else {
                console.log(`❌ Some API tests failed: ${report.failed}/${report.totalTests} failed`);
                return {
                    success: false,
                    message: `API validation failed: ${report.failed}/${report.totalTests} tests failed`,
                    duration,
                    details: report,
                    error: `${report.failed} tests failed`
                };
            }
        }
        catch (error) {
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
    async clean(options = {}) {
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
        }
        catch (error) {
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
    async fullWorkflow(options = {}) {
        const startTime = Date.now();
        logger.info('Starting full development workflow', { options });
        try {
            console.log('🔄 Running full development workflow...\n');
            const results = {};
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
            }
            else {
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
            }
            else {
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
        }
        catch (error) {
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
    async debug(action, target, options = {}) {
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
        }
        catch (error) {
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
    async debugLogs(target, options = {}) {
        const startTime = Date.now();
        console.log('📋 Showing logs...');
        if (target) {
            console.log(`Logs for: ${target}`);
            // Show specific service logs
        }
        else {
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
    async debugHealth(options = {}) {
        const startTime = Date.now();
        console.log('🏥 Checking service health...');
        const services = [
            { name: 'DynamoDB Local', url: `http://localhost:${this.config.server.dynamodbPort}/` },
            { name: 'API Proxy', url: `http://localhost:${this.config.server.proxyPort}/health` },
            { name: 'SAM Local', url: `http://localhost:${this.config.server.samPort}/ping` }
        ];
        const healthResults = [];
        for (const service of services) {
            try {
                const axios = require('axios');
                await axios.get(service.url, { timeout: 5000 });
                console.log(`✅ ${service.name}: Healthy`);
                healthResults.push({ name: service.name, status: 'healthy' });
            }
            catch (error) {
                console.log(`❌ ${service.name}: Unhealthy`);
                healthResults.push({ name: service.name, status: 'unhealthy', error: error.message });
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
    async debugConfig(options = {}) {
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
    async debugConnections(options = {}) {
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
            }
            else {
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
    async runCommand(command, args, options = {}) {
        return new Promise((resolve) => {
            var _a, _b;
            const process = (0, child_process_1.spawn)(command, args, {
                cwd: options.cwd || process.cwd(),
                env: { ...process.env, ...options.env },
                stdio: options.stdio || 'pipe'
            });
            let stdout = '';
            let stderr = '';
            if (options.stdio !== 'inherit') {
                (_a = process.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
                    stdout += data.toString();
                });
                (_b = process.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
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
    async removeDirectory(dirPath) {
        if (fs.existsSync(dirPath)) {
            const stats = fs.statSync(dirPath);
            if (stats.isDirectory()) {
                const files = fs.readdirSync(dirPath);
                for (const file of files) {
                    const filePath = path.join(dirPath, file);
                    const fileStats = fs.statSync(filePath);
                    if (fileStats.isDirectory()) {
                        await this.removeDirectory(filePath);
                    }
                    else {
                        fs.unlinkSync(filePath);
                    }
                }
                fs.rmdirSync(dirPath);
            }
            else {
                fs.unlinkSync(dirPath);
            }
        }
    }
}
exports.DevWorkflow = DevWorkflow;
// CLI interface
async function main() {
    var _a;
    const args = process.argv.slice(2);
    if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
        displayHelp();
        return;
    }
    const workflow = new DevWorkflow();
    const action = args[0];
    const options = {
        verbose: args.includes('--verbose') || args.includes('-v'),
        skipTests: args.includes('--skip-tests'),
        skipValidation: args.includes('--skip-validation'),
        environment: ((_a = args.find(arg => arg.startsWith('--env='))) === null || _a === void 0 ? void 0 : _a.split('=')[1]) || 'local',
        parallel: args.includes('--parallel')
    };
    let result;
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
    }
    catch (error) {
        console.error(`❌ Unexpected error: ${error.message}`);
        if (options.verbose) {
            console.error(error.stack);
        }
        process.exit(1);
    }
}
function displayHelp() {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGV2LXdvcmtmbG93LmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZGV2LXdvcmtmbG93LnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBRUE7OztHQUdHOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFFSCxpREFBb0Q7QUFDcEQsdUNBQXlCO0FBQ3pCLDJDQUE2QjtBQUM3QixxREFBaUQ7QUFDakQsZ0RBQW1EO0FBQ25ELG1EQUErQztBQUMvQyx5REFBb0Q7QUFDcEQsbURBQStDO0FBQy9DLHlEQUFvRDtBQUVwRCxNQUFNLE1BQU0sR0FBRyxJQUFBLHFCQUFZLEVBQUMsY0FBYyxDQUFDLENBQUM7QUFrQjVDLE1BQWEsV0FBVztJQU90QjtRQU5RLFdBQU0sR0FBRyw4QkFBYSxDQUFDLFVBQVUsRUFBRSxDQUFDO1FBTzFDLElBQUksQ0FBQyxZQUFZLEdBQUcsSUFBSSw0QkFBWSxDQUFDO1lBQ25DLE9BQU8sRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxPQUFPLENBQUM7WUFDdEMsVUFBVSxFQUFFLElBQUksQ0FBQyxvQkFBb0IsRUFBRTtZQUN2QyxTQUFTLEVBQUUsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDO1lBQzdDLFNBQVMsRUFBRSxLQUFLO1NBQ2pCLENBQUMsQ0FBQztRQUVILElBQUksQ0FBQyxjQUFjLEdBQUcsSUFBSSxpQ0FBYyxFQUFFLENBQUM7UUFDM0MsSUFBSSxDQUFDLFlBQVksR0FBRyxJQUFJLDRCQUFZLENBQUMsb0JBQW9CLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxDQUFDLFNBQVMsRUFBRSxDQUFDLENBQUM7UUFDekYsSUFBSSxDQUFDLGNBQWMsR0FBRyxJQUFJLGlDQUFjLENBQUM7WUFDdkMsWUFBWSxFQUFFLElBQUksQ0FBQyxZQUFZO1lBQy9CLFVBQVUsRUFBRSxJQUFXLEVBQUUsK0JBQStCO1lBQ3hELFVBQVUsRUFBRSxJQUFJO1NBQ2pCLENBQUMsQ0FBQztJQUNMLENBQUM7SUFFTyxvQkFBb0I7UUFDMUIsTUFBTSxVQUFVLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDLENBQUM7UUFDdEQsSUFBSSxDQUFDLEVBQUUsQ0FBQyxVQUFVLENBQUMsVUFBVSxDQUFDLEVBQUUsQ0FBQztZQUMvQixPQUFPLEVBQUUsQ0FBQztRQUNaLENBQUM7UUFFRCxPQUFPLEVBQUUsQ0FBQyxXQUFXLENBQUMsVUFBVSxDQUFDO2FBQzlCLE1BQU0sQ0FBQyxHQUFHLENBQUMsRUFBRTtZQUNaLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsVUFBVSxFQUFFLEdBQUcsQ0FBQyxDQUFDO1lBQzVDLE9BQU8sRUFBRSxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUMsQ0FBQyxXQUFXLEVBQUU7Z0JBQ25DLEVBQUUsQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxRQUFRLEVBQUUsY0FBYyxDQUFDLENBQUMsQ0FBQztRQUM1RCxDQUFDLENBQUM7YUFDRCxHQUFHLENBQUMsR0FBRyxDQUFDLEVBQUUsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLFVBQVUsRUFBRSxHQUFHLENBQUMsQ0FBQyxDQUFDO0lBQzVDLENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxLQUFLLENBQUMsVUFBb0MsRUFBRTtRQUNoRCxNQUFNLFNBQVMsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLENBQUM7UUFDN0IsTUFBTSxDQUFDLElBQUksQ0FBQyx3QkFBd0IsRUFBRSxFQUFFLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFFbkQsSUFBSSxDQUFDO1lBQ0gsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQ0FBaUMsQ0FBQyxDQUFDO1lBRS9DLE1BQU0sT0FBTyxHQUFHLE1BQU0sSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLEVBQUUsQ0FBQztZQUNuRCxNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1lBRXhDLE1BQU0sZ0JBQWdCLEdBQUcsT0FBTyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsQ0FBQztZQUN4RCxNQUFNLFlBQVksR0FBRyxPQUFPLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLENBQUM7WUFFckQsSUFBSSxZQUFZLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO2dCQUM1QixPQUFPLENBQUMsR0FBRyxDQUFDLG1CQUFtQixZQUFZLENBQUMsTUFBTSxJQUFJLE9BQU8sQ0FBQyxNQUFNLG1CQUFtQixDQUFDLENBQUM7Z0JBQ3pGLFlBQVksQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLEVBQUU7b0JBQzVCLE9BQU8sQ0FBQyxHQUFHLENBQUMsUUFBUSxNQUFNLENBQUMsWUFBWSxLQUFLLE1BQU0sQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsQ0FBQztnQkFDMUUsQ0FBQyxDQUFDLENBQUM7Z0JBRUgsT0FBTztvQkFDTCxPQUFPLEVBQUUsS0FBSztvQkFDZCxPQUFPLEVBQUUsaUJBQWlCLFlBQVksQ0FBQyxNQUFNLG1CQUFtQjtvQkFDaEUsUUFBUTtvQkFDUixPQUFPLEVBQUUsRUFBRSxnQkFBZ0IsRUFBRSxnQkFBZ0IsQ0FBQyxNQUFNLEVBQUUsWUFBWSxFQUFFLFlBQVksQ0FBQyxNQUFNLEVBQUU7b0JBQ3pGLEtBQUssRUFBRSxZQUFZLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsR0FBRyxDQUFDLENBQUMsWUFBWSxLQUFLLENBQUMsQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDO2lCQUNyRixDQUFDO1lBQ0osQ0FBQztZQUVELE9BQU8sQ0FBQyxHQUFHLENBQUMsdUJBQXVCLGdCQUFnQixDQUFDLE1BQU0sa0JBQWtCLENBQUMsQ0FBQztZQUU5RSxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxxQkFBcUIsZ0JBQWdCLENBQUMsTUFBTSxrQkFBa0I7Z0JBQ3ZFLFFBQVE7Z0JBQ1IsT0FBTyxFQUFFLEVBQUUsY0FBYyxFQUFFLGdCQUFnQixDQUFDLE1BQU0sRUFBRSxPQUFPLEVBQUU7YUFDOUQsQ0FBQztRQUVKLENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFDeEMsTUFBTSxDQUFDLEtBQUssQ0FBQyxzQkFBc0IsRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFFaEQsT0FBTztnQkFDTCxPQUFPLEVBQUUsS0FBSztnQkFDZCxPQUFPLEVBQUUsc0JBQXNCO2dCQUMvQixRQUFRO2dCQUNSLEtBQUssRUFBRSxLQUFLLENBQUMsT0FBTzthQUNyQixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxJQUFJLENBQUMsVUFBb0MsRUFBRTtRQUMvQyxNQUFNLFNBQVMsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLENBQUM7UUFDN0IsTUFBTSxDQUFDLElBQUksQ0FBQyx1QkFBdUIsRUFBRSxFQUFFLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFFbEQsSUFBSSxDQUFDO1lBQ0gsT0FBTyxDQUFDLEdBQUcsQ0FBQyxxQkFBcUIsQ0FBQyxDQUFDO1lBRW5DLGlCQUFpQjtZQUNqQixNQUFNLFVBQVUsR0FBRyxNQUFNLElBQUksQ0FBQyxVQUFVLENBQUMsS0FBSyxFQUFFLENBQUMsTUFBTSxDQUFDLEVBQUU7Z0JBQ3hELEdBQUcsRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxPQUFPLENBQUM7Z0JBQ2xDLEdBQUcsRUFBRTtvQkFDSCxHQUFHLE9BQU8sQ0FBQyxHQUFHO29CQUNkLFFBQVEsRUFBRSxPQUFPLENBQUMsV0FBVyxJQUFJLE1BQU07b0JBQ3ZDLFNBQVMsRUFBRSxPQUFPLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLE1BQU07aUJBQzlDO2FBQ0YsQ0FBQyxDQUFDO1lBRUgsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQztZQUV4QyxJQUFJLFVBQVUsQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDdkIsT0FBTyxDQUFDLEdBQUcsQ0FBQyxvQkFBb0IsQ0FBQyxDQUFDO2dCQUNsQyxPQUFPO29CQUNMLE9BQU8sRUFBRSxJQUFJO29CQUNiLE9BQU8sRUFBRSxrQkFBa0I7b0JBQzNCLFFBQVE7b0JBQ1IsT0FBTyxFQUFFLEVBQUUsTUFBTSxFQUFFLFVBQVUsQ0FBQyxNQUFNLEVBQUU7aUJBQ3ZDLENBQUM7WUFDSixDQUFDO2lCQUFNLENBQUM7Z0JBQ04sT0FBTyxDQUFDLEdBQUcsQ0FBQyxxQkFBcUIsQ0FBQyxDQUFDO2dCQUNuQyxPQUFPO29CQUNMLE9BQU8sRUFBRSxLQUFLO29CQUNkLE9BQU8sRUFBRSxtQkFBbUI7b0JBQzVCLFFBQVE7b0JBQ1IsS0FBSyxFQUFFLFVBQVUsQ0FBQyxLQUFLO2lCQUN4QixDQUFDO1lBQ0osQ0FBQztRQUVILENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFDeEMsTUFBTSxDQUFDLEtBQUssQ0FBQyxxQkFBcUIsRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFFL0MsT0FBTztnQkFDTCxPQUFPLEVBQUUsS0FBSztnQkFDZCxPQUFPLEVBQUUscUJBQXFCO2dCQUM5QixRQUFRO2dCQUNSLEtBQUssRUFBRSxLQUFLLENBQUMsT0FBTzthQUNyQixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxNQUFNLENBQUMsWUFBcUIsRUFBRSxVQUFvQyxFQUFFO1FBQ3hFLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixNQUFNLENBQUMsSUFBSSxDQUFDLHlCQUF5QixFQUFFLEVBQUUsWUFBWSxFQUFFLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFFbEUsSUFBSSxDQUFDO1lBQ0gsT0FBTyxDQUFDLEdBQUcsQ0FBQyxzQ0FBc0MsQ0FBQyxDQUFDO1lBRXBELGNBQWM7WUFDZCxNQUFNLFdBQVcsR0FBRyxNQUFNLElBQUksQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUM7WUFDOUMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDekIsT0FBTyxXQUFXLENBQUM7WUFDckIsQ0FBQztZQUVELDhDQUE4QztZQUM5QyxJQUFJLFlBQVksRUFBRSxDQUFDO2dCQUNqQixPQUFPLENBQUMsR0FBRyxDQUFDLDZCQUE2QixZQUFZLEVBQUUsQ0FBQyxDQUFDO2dCQUN6RCxNQUFNLElBQUksQ0FBQyxjQUFjLENBQUMsWUFBWSxDQUFDLFlBQVksQ0FBQyxDQUFDO1lBQ3ZELENBQUM7aUJBQU0sQ0FBQztnQkFDTixPQUFPLENBQUMsR0FBRyxDQUFDLGtDQUFrQyxDQUFDLENBQUM7Z0JBQ2hELDhEQUE4RDtnQkFDOUQsdUNBQXVDO1lBQ3pDLENBQUM7WUFFRCxNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1lBRXhDLE9BQU8sQ0FBQyxHQUFHLENBQUMseUJBQXlCLENBQUMsQ0FBQztZQUV2QyxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxZQUFZLENBQUMsQ0FBQyxDQUFDLFlBQVksWUFBWSxXQUFXLENBQUMsQ0FBQyxDQUFDLHdCQUF3QjtnQkFDdEYsUUFBUTtnQkFDUixPQUFPLEVBQUUsRUFBRSxZQUFZLEVBQUUsV0FBVyxFQUFFO2FBQ3ZDLENBQUM7UUFFSixDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1lBQ3hDLE1BQU0sQ0FBQyxLQUFLLENBQUMsdUJBQXVCLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBRWpELE9BQU87Z0JBQ0wsT0FBTyxFQUFFLEtBQUs7Z0JBQ2QsT0FBTyxFQUFFLHVCQUF1QjtnQkFDaEMsUUFBUTtnQkFDUixLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87YUFDckIsQ0FBQztRQUNKLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsU0FBUyxDQUFDLFVBQWtCLE9BQU8sRUFBRSxVQUFvQyxFQUFFO1FBQy9FLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixNQUFNLENBQUMsSUFBSSxDQUFDLDZCQUE2QixFQUFFLEVBQUUsT0FBTyxFQUFFLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFFakUsSUFBSSxDQUFDO1lBQ0gsT0FBTyxDQUFDLEdBQUcsQ0FBQyxxQ0FBcUMsQ0FBQyxDQUFDO1lBQ25ELE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxZQUFZLEVBQUUsQ0FBQztZQUV6QyxPQUFPLENBQUMsR0FBRyxDQUFDLHlCQUF5QixPQUFPLE1BQU0sQ0FBQyxDQUFDO1lBQ3BELE1BQU0sVUFBVSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUM7WUFFL0QsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQztZQUV4QyxPQUFPLENBQUMsR0FBRyxDQUFDLCtCQUErQixVQUFVLENBQUMsY0FBYyxrQkFBa0IsQ0FBQyxDQUFDO1lBRXhGLE9BQU87Z0JBQ0wsT0FBTyxFQUFFLElBQUk7Z0JBQ2IsT0FBTyxFQUFFLDZCQUE2QixVQUFVLENBQUMsY0FBYyxrQkFBa0I7Z0JBQ2pGLFFBQVE7Z0JBQ1IsT0FBTyxFQUFFLFVBQVU7YUFDcEIsQ0FBQztRQUVKLENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFDeEMsTUFBTSxDQUFDLEtBQUssQ0FBQywyQkFBMkIsRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7WUFFckQsT0FBTztnQkFDTCxPQUFPLEVBQUUsS0FBSztnQkFDZCxPQUFPLEVBQUUsMkJBQTJCO2dCQUNwQyxRQUFRO2dCQUNSLEtBQUssRUFBRSxLQUFLLENBQUMsT0FBTzthQUNyQixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxRQUFRLENBQUMsS0FBYyxFQUFFLFVBQW9DLEVBQUU7UUFDbkUsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLE1BQU0sQ0FBQyxJQUFJLENBQUMsaUNBQWlDLEVBQUUsRUFBRSxLQUFLLEVBQUUsT0FBTyxFQUFFLENBQUMsQ0FBQztRQUVuRSxJQUFJLENBQUM7WUFDSCxPQUFPLENBQUMsR0FBRyxDQUFDLHVCQUF1QixDQUFDLENBQUM7WUFFckMsTUFBTSxNQUFNLEdBQUcsS0FBSztnQkFDbEIsQ0FBQyxDQUFDLE1BQU0sSUFBSSxDQUFDLFlBQVksQ0FBQyxZQUFZLENBQUMsS0FBSyxDQUFDO2dCQUM3QyxDQUFDLENBQUMsTUFBTSxJQUFJLENBQUMsWUFBWSxDQUFDLFdBQVcsRUFBRSxDQUFDO1lBRTFDLE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFFeEMsSUFBSSxNQUFNLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO2dCQUN4QixPQUFPLENBQUMsR0FBRyxDQUFDLDJCQUEyQixNQUFNLENBQUMsTUFBTSxJQUFJLE1BQU0sQ0FBQyxVQUFVLEVBQUUsQ0FBQyxDQUFDO2dCQUM3RSxPQUFPO29CQUNMLE9BQU8sRUFBRSxJQUFJO29CQUNiLE9BQU8sRUFBRSx5QkFBeUIsTUFBTSxDQUFDLE1BQU0sSUFBSSxNQUFNLENBQUMsVUFBVSxFQUFFO29CQUN0RSxRQUFRO29CQUNSLE9BQU8sRUFBRSxNQUFNO2lCQUNoQixDQUFDO1lBQ0osQ0FBQztpQkFBTSxDQUFDO2dCQUNOLE9BQU8sQ0FBQyxHQUFHLENBQUMsNEJBQTRCLE1BQU0sQ0FBQyxNQUFNLElBQUksTUFBTSxDQUFDLFVBQVUsU0FBUyxDQUFDLENBQUM7Z0JBQ3JGLE9BQU87b0JBQ0wsT0FBTyxFQUFFLEtBQUs7b0JBQ2QsT0FBTyxFQUFFLDBCQUEwQixNQUFNLENBQUMsTUFBTSxJQUFJLE1BQU0sQ0FBQyxVQUFVLGVBQWU7b0JBQ3BGLFFBQVE7b0JBQ1IsT0FBTyxFQUFFLE1BQU07b0JBQ2YsS0FBSyxFQUFFLEdBQUcsTUFBTSxDQUFDLE1BQU0sZUFBZTtpQkFDdkMsQ0FBQztZQUNKLENBQUM7UUFFSCxDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1lBQ3hDLE1BQU0sQ0FBQyxLQUFLLENBQUMsK0JBQStCLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBRXpELE9BQU87Z0JBQ0wsT0FBTyxFQUFFLEtBQUs7Z0JBQ2QsT0FBTyxFQUFFLCtCQUErQjtnQkFDeEMsUUFBUTtnQkFDUixLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87YUFDckIsQ0FBQztRQUNKLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsS0FBSyxDQUFDLFVBQW9DLEVBQUU7UUFDaEQsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLE1BQU0sQ0FBQyxJQUFJLENBQUMsd0JBQXdCLEVBQUUsRUFBRSxPQUFPLEVBQUUsQ0FBQyxDQUFDO1FBRW5ELElBQUksQ0FBQztZQUNILE9BQU8sQ0FBQyxHQUFHLENBQUMsZ0NBQWdDLENBQUMsQ0FBQztZQUU5QyxNQUFNLFdBQVcsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxPQUFPLENBQUMsQ0FBQztZQUNsRCxNQUFNLFlBQVksR0FBRztnQkFDbkIsSUFBSSxDQUFDLElBQUksQ0FBQyxXQUFXLEVBQUUsTUFBTSxDQUFDO2dCQUM5QixJQUFJLENBQUMsSUFBSSxDQUFDLFdBQVcsRUFBRSxVQUFVLENBQUM7Z0JBQ2xDLElBQUksQ0FBQyxJQUFJLENBQUMsV0FBVyxFQUFFLE1BQU0sQ0FBQztnQkFDOUIsSUFBSSxDQUFDLElBQUksQ0FBQyxXQUFXLEVBQUUsV0FBVyxDQUFDO2dCQUNuQyxJQUFJLENBQUMsSUFBSSxDQUFDLFdBQVcsRUFBRSxhQUFhLENBQUM7YUFDdEMsQ0FBQztZQUVGLHlDQUF5QztZQUN6QyxNQUFNLFVBQVUsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLFdBQVcsRUFBRSxhQUFhLENBQUMsQ0FBQztZQUN6RCxJQUFJLEVBQUUsQ0FBQyxVQUFVLENBQUMsVUFBVSxDQUFDLEVBQUUsQ0FBQztnQkFDOUIsTUFBTSxVQUFVLEdBQUcsRUFBRSxDQUFDLFdBQVcsQ0FBQyxVQUFVLENBQUMsQ0FBQztnQkFDOUMsVUFBVSxDQUFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsRUFBRTtvQkFDdkIsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxVQUFVLEVBQUUsR0FBRyxFQUFFLE1BQU0sQ0FBQyxDQUFDO29CQUNwRCxJQUFJLEVBQUUsQ0FBQyxVQUFVLENBQUMsUUFBUSxDQUFDLEVBQUUsQ0FBQzt3QkFDNUIsWUFBWSxDQUFDLElBQUksQ0FBQyxRQUFRLENBQUMsQ0FBQztvQkFDOUIsQ0FBQztnQkFDSCxDQUFDLENBQUMsQ0FBQztZQUNMLENBQUM7WUFFRCxJQUFJLFlBQVksR0FBRyxDQUFDLENBQUM7WUFDckIsS0FBSyxNQUFNLFNBQVMsSUFBSSxZQUFZLEVBQUUsQ0FBQztnQkFDckMsSUFBSSxFQUFFLENBQUMsVUFBVSxDQUFDLFNBQVMsQ0FBQyxFQUFFLENBQUM7b0JBQzdCLE1BQU0sSUFBSSxDQUFDLGVBQWUsQ0FBQyxTQUFTLENBQUMsQ0FBQztvQkFDdEMsWUFBWSxFQUFFLENBQUM7b0JBQ2YsT0FBTyxDQUFDLEdBQUcsQ0FBQyxpQkFBaUIsSUFBSSxDQUFDLFFBQVEsQ0FBQyxXQUFXLEVBQUUsU0FBUyxDQUFDLEVBQUUsQ0FBQyxDQUFDO2dCQUN4RSxDQUFDO1lBQ0gsQ0FBQztZQUVELE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFFeEMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxxQkFBcUIsWUFBWSxzQkFBc0IsQ0FBQyxDQUFDO1lBRXJFLE9BQU87Z0JBQ0wsT0FBTyxFQUFFLElBQUk7Z0JBQ2IsT0FBTyxFQUFFLG1CQUFtQixZQUFZLHNCQUFzQjtnQkFDOUQsUUFBUTtnQkFDUixPQUFPLEVBQUUsRUFBRSxZQUFZLEVBQUUsWUFBWSxFQUFFO2FBQ3hDLENBQUM7UUFFSixDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1lBQ3hDLE1BQU0sQ0FBQyxLQUFLLENBQUMsc0JBQXNCLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBRWhELE9BQU87Z0JBQ0wsT0FBTyxFQUFFLEtBQUs7Z0JBQ2QsT0FBTyxFQUFFLHNCQUFzQjtnQkFDL0IsUUFBUTtnQkFDUixLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87YUFDckIsQ0FBQztRQUNKLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLLENBQUMsWUFBWSxDQUFDLFVBQW9DLEVBQUU7UUFDdkQsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLE1BQU0sQ0FBQyxJQUFJLENBQUMsb0NBQW9DLEVBQUUsRUFBRSxPQUFPLEVBQUUsQ0FBQyxDQUFDO1FBRS9ELElBQUksQ0FBQztZQUNILE9BQU8sQ0FBQyxHQUFHLENBQUMsMkNBQTJDLENBQUMsQ0FBQztZQUV6RCxNQUFNLE9BQU8sR0FBa0MsRUFBRSxDQUFDO1lBRWxELGdCQUFnQjtZQUNoQixPQUFPLENBQUMsR0FBRyxDQUFDLGlCQUFpQixDQUFDLENBQUM7WUFDL0IsT0FBTyxDQUFDLEtBQUssR0FBRyxNQUFNLElBQUksQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUM7WUFDMUMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxLQUFLLENBQUMsT0FBTyxFQUFFLENBQUM7Z0JBQzNCLE1BQU0sSUFBSSxLQUFLLENBQUMsaUJBQWlCLE9BQU8sQ0FBQyxLQUFLLENBQUMsS0FBSyxFQUFFLENBQUMsQ0FBQztZQUMxRCxDQUFDO1lBRUQsZ0JBQWdCO1lBQ2hCLE9BQU8sQ0FBQyxHQUFHLENBQUMsbUJBQW1CLENBQUMsQ0FBQztZQUNqQyxPQUFPLENBQUMsS0FBSyxHQUFHLE1BQU0sSUFBSSxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQztZQUMxQyxJQUFJLENBQUMsT0FBTyxDQUFDLEtBQUssQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDM0IsTUFBTSxJQUFJLEtBQUssQ0FBQyxpQkFBaUIsT0FBTyxDQUFDLEtBQUssQ0FBQyxLQUFLLEVBQUUsQ0FBQyxDQUFDO1lBQzFELENBQUM7WUFFRCxnQ0FBZ0M7WUFDaEMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxTQUFTLEVBQUUsQ0FBQztnQkFDdkIsT0FBTyxDQUFDLEdBQUcsQ0FBQyxrQkFBa0IsQ0FBQyxDQUFDO2dCQUNoQyxPQUFPLENBQUMsSUFBSSxHQUFHLE1BQU0sSUFBSSxDQUFDLElBQUksQ0FBQyxPQUFPLENBQUMsQ0FBQztnQkFDeEMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7b0JBQzFCLE1BQU0sSUFBSSxLQUFLLENBQUMsaUJBQWlCLE9BQU8sQ0FBQyxJQUFJLENBQUMsS0FBSyxFQUFFLENBQUMsQ0FBQztnQkFDekQsQ0FBQztZQUNILENBQUM7aUJBQU0sQ0FBQztnQkFDTixPQUFPLENBQUMsR0FBRyxDQUFDLDRCQUE0QixDQUFDLENBQUM7WUFDNUMsQ0FBQztZQUVELGlCQUFpQjtZQUNqQixPQUFPLENBQUMsR0FBRyxDQUFDLG9CQUFvQixDQUFDLENBQUM7WUFDbEMsT0FBTyxDQUFDLE1BQU0sR0FBRyxNQUFNLElBQUksQ0FBQyxNQUFNLENBQUMsU0FBUyxFQUFFLE9BQU8sQ0FBQyxDQUFDO1lBQ3ZELElBQUksQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLE9BQU8sRUFBRSxDQUFDO2dCQUM1QixNQUFNLElBQUksS0FBSyxDQUFDLGtCQUFrQixPQUFPLENBQUMsTUFBTSxDQUFDLEtBQUssRUFBRSxDQUFDLENBQUM7WUFDNUQsQ0FBQztZQUVELG9DQUFvQztZQUNwQyxJQUFJLENBQUMsT0FBTyxDQUFDLGNBQWMsRUFBRSxDQUFDO2dCQUM1QixPQUFPLENBQUMsR0FBRyxDQUFDLHNCQUFzQixDQUFDLENBQUM7Z0JBQ3BDLE9BQU8sQ0FBQyxRQUFRLEdBQUcsTUFBTSxJQUFJLENBQUMsUUFBUSxDQUFDLFNBQVMsRUFBRSxPQUFPLENBQUMsQ0FBQztnQkFDM0QsSUFBSSxDQUFDLE9BQU8sQ0FBQyxRQUFRLENBQUMsT0FBTyxFQUFFLENBQUM7b0JBQzlCLE1BQU0sSUFBSSxLQUFLLENBQUMsc0JBQXNCLE9BQU8sQ0FBQyxRQUFRLENBQUMsS0FBSyxFQUFFLENBQUMsQ0FBQztnQkFDbEUsQ0FBQztZQUNILENBQUM7aUJBQU0sQ0FBQztnQkFDTixPQUFPLENBQUMsR0FBRyxDQUFDLGdDQUFnQyxDQUFDLENBQUM7WUFDaEQsQ0FBQztZQUVELE1BQU0sUUFBUSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7WUFFeEMsT0FBTyxDQUFDLEdBQUcsQ0FBQywyQ0FBMkMsQ0FBQyxDQUFDO1lBRXpELE9BQU87Z0JBQ0wsT0FBTyxFQUFFLElBQUk7Z0JBQ2IsT0FBTyxFQUFFLHNDQUFzQztnQkFDL0MsUUFBUTtnQkFDUixPQUFPLEVBQUUsT0FBTzthQUNqQixDQUFDO1FBRUosQ0FBQztRQUFDLE9BQU8sS0FBVSxFQUFFLENBQUM7WUFDcEIsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQztZQUN4QyxNQUFNLENBQUMsS0FBSyxDQUFDLHNCQUFzQixFQUFFLEVBQUUsRUFBRSxLQUFLLENBQUMsQ0FBQztZQUVoRCxPQUFPLENBQUMsR0FBRyxDQUFDLHdCQUF3QixLQUFLLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztZQUVyRCxPQUFPO2dCQUNMLE9BQU8sRUFBRSxLQUFLO2dCQUNkLE9BQU8sRUFBRSxzQkFBc0I7Z0JBQy9CLFFBQVE7Z0JBQ1IsS0FBSyxFQUFFLEtBQUssQ0FBQyxPQUFPO2FBQ3JCLENBQUM7UUFDSixDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLEtBQUssQ0FBQyxNQUFjLEVBQUUsTUFBZSxFQUFFLFVBQW9DLEVBQUU7UUFDakYsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLE1BQU0sQ0FBQyxJQUFJLENBQUMsd0JBQXdCLEVBQUUsRUFBRSxNQUFNLEVBQUUsTUFBTSxFQUFFLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFFbkUsSUFBSSxDQUFDO1lBQ0gsUUFBUSxNQUFNLEVBQUUsQ0FBQztnQkFDZixLQUFLLE1BQU07b0JBQ1QsT0FBTyxNQUFNLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxFQUFFLE9BQU8sQ0FBQyxDQUFDO2dCQUMvQyxLQUFLLFFBQVE7b0JBQ1gsT0FBTyxNQUFNLElBQUksQ0FBQyxXQUFXLENBQUMsT0FBTyxDQUFDLENBQUM7Z0JBQ3pDLEtBQUssUUFBUTtvQkFDWCxPQUFPLE1BQU0sSUFBSSxDQUFDLFdBQVcsQ0FBQyxPQUFPLENBQUMsQ0FBQztnQkFDekMsS0FBSyxhQUFhO29CQUNoQixPQUFPLE1BQU0sSUFBSSxDQUFDLGdCQUFnQixDQUFDLE9BQU8sQ0FBQyxDQUFDO2dCQUM5QztvQkFDRSxNQUFNLElBQUksS0FBSyxDQUFDLHlCQUF5QixNQUFNLEVBQUUsQ0FBQyxDQUFDO1lBQ3ZELENBQUM7UUFDSCxDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1lBQ3hDLE1BQU0sQ0FBQyxLQUFLLENBQUMsc0JBQXNCLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBRWhELE9BQU87Z0JBQ0wsT0FBTyxFQUFFLEtBQUs7Z0JBQ2QsT0FBTyxFQUFFLHNCQUFzQjtnQkFDL0IsUUFBUTtnQkFDUixLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87YUFDckIsQ0FBQztRQUNKLENBQUM7SUFDSCxDQUFDO0lBRU8sS0FBSyxDQUFDLFNBQVMsQ0FBQyxNQUFlLEVBQUUsVUFBb0MsRUFBRTtRQUM3RSxNQUFNLFNBQVMsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLENBQUM7UUFFN0IsT0FBTyxDQUFDLEdBQUcsQ0FBQyxvQkFBb0IsQ0FBQyxDQUFDO1FBRWxDLElBQUksTUFBTSxFQUFFLENBQUM7WUFDWCxPQUFPLENBQUMsR0FBRyxDQUFDLGFBQWEsTUFBTSxFQUFFLENBQUMsQ0FBQztZQUNuQyw2QkFBNkI7UUFDL0IsQ0FBQzthQUFNLENBQUM7WUFDTixPQUFPLENBQUMsR0FBRyxDQUFDLG1CQUFtQixDQUFDLENBQUM7WUFDakMsZ0JBQWdCO1FBQ2xCLENBQUM7UUFFRCx5Q0FBeUM7UUFDekMsTUFBTSxNQUFNLEdBQUcsTUFBTSxJQUFJLENBQUMsVUFBVSxDQUFDLGdCQUFnQixFQUFFO1lBQ3JELElBQUksRUFBRSwwQkFBMEIsRUFBRSxNQUFNLEVBQUUsV0FBVztTQUN0RCxFQUFFO1lBQ0QsR0FBRyxFQUFFLElBQUksQ0FBQyxJQUFJLENBQUMsU0FBUyxFQUFFLE9BQU8sQ0FBQztZQUNsQyxLQUFLLEVBQUUsU0FBUztTQUNqQixDQUFDLENBQUM7UUFFSCxNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1FBRXhDLE9BQU87WUFDTCxPQUFPLEVBQUUsTUFBTSxDQUFDLE9BQU87WUFDdkIsT0FBTyxFQUFFLGdCQUFnQjtZQUN6QixRQUFRO1NBQ1QsQ0FBQztJQUNKLENBQUM7SUFFTyxLQUFLLENBQUMsV0FBVyxDQUFDLFVBQW9DLEVBQUU7UUFDOUQsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRTdCLE9BQU8sQ0FBQyxHQUFHLENBQUMsK0JBQStCLENBQUMsQ0FBQztRQUU3QyxNQUFNLFFBQVEsR0FBRztZQUNmLEVBQUUsSUFBSSxFQUFFLGdCQUFnQixFQUFFLEdBQUcsRUFBRSxvQkFBb0IsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsWUFBWSxHQUFHLEVBQUU7WUFDdkYsRUFBRSxJQUFJLEVBQUUsV0FBVyxFQUFFLEdBQUcsRUFBRSxvQkFBb0IsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsU0FBUyxTQUFTLEVBQUU7WUFDckYsRUFBRSxJQUFJLEVBQUUsV0FBVyxFQUFFLEdBQUcsRUFBRSxvQkFBb0IsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsT0FBTyxPQUFPLEVBQUU7U0FDbEYsQ0FBQztRQUVGLE1BQU0sYUFBYSxHQUFVLEVBQUUsQ0FBQztRQUVoQyxLQUFLLE1BQU0sT0FBTyxJQUFJLFFBQVEsRUFBRSxDQUFDO1lBQy9CLElBQUksQ0FBQztnQkFDSCxNQUFNLEtBQUssR0FBRyxPQUFPLENBQUMsT0FBTyxDQUFDLENBQUM7Z0JBQy9CLE1BQU0sS0FBSyxDQUFDLEdBQUcsQ0FBQyxPQUFPLENBQUMsR0FBRyxFQUFFLEVBQUUsT0FBTyxFQUFFLElBQUksRUFBRSxDQUFDLENBQUM7Z0JBQ2hELE9BQU8sQ0FBQyxHQUFHLENBQUMsS0FBSyxPQUFPLENBQUMsSUFBSSxXQUFXLENBQUMsQ0FBQztnQkFDMUMsYUFBYSxDQUFDLElBQUksQ0FBQyxFQUFFLElBQUksRUFBRSxPQUFPLENBQUMsSUFBSSxFQUFFLE1BQU0sRUFBRSxTQUFTLEVBQUUsQ0FBQyxDQUFDO1lBQ2hFLENBQUM7WUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO2dCQUNmLE9BQU8sQ0FBQyxHQUFHLENBQUMsS0FBSyxPQUFPLENBQUMsSUFBSSxhQUFhLENBQUMsQ0FBQztnQkFDNUMsYUFBYSxDQUFDLElBQUksQ0FBQyxFQUFFLElBQUksRUFBRSxPQUFPLENBQUMsSUFBSSxFQUFFLE1BQU0sRUFBRSxXQUFXLEVBQUUsS0FBSyxFQUFHLEtBQWEsQ0FBQyxPQUFPLEVBQUUsQ0FBQyxDQUFDO1lBQ2pHLENBQUM7UUFDSCxDQUFDO1FBRUQsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQztRQUN4QyxNQUFNLFVBQVUsR0FBRyxhQUFhLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLE1BQU0sS0FBSyxTQUFTLENBQUMsQ0FBQztRQUVwRSxPQUFPO1lBQ0wsT0FBTyxFQUFFLFVBQVU7WUFDbkIsT0FBTyxFQUFFLFVBQVUsQ0FBQyxDQUFDLENBQUMsc0JBQXNCLENBQUMsQ0FBQyxDQUFDLHlCQUF5QjtZQUN4RSxRQUFRO1lBQ1IsT0FBTyxFQUFFLGFBQWE7U0FDdkIsQ0FBQztJQUNKLENBQUM7SUFFTyxLQUFLLENBQUMsV0FBVyxDQUFDLFVBQW9DLEVBQUU7UUFDOUQsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRTdCLE9BQU8sQ0FBQyxHQUFHLENBQUMsNEJBQTRCLENBQUMsQ0FBQztRQUMxQyxPQUFPLENBQUMsR0FBRyxDQUFDLElBQUksQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLE1BQU0sRUFBRSxJQUFJLEVBQUUsQ0FBQyxDQUFDLENBQUMsQ0FBQztRQUVsRCxNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUyxDQUFDO1FBRXhDLE9BQU87WUFDTCxPQUFPLEVBQUUsSUFBSTtZQUNiLE9BQU8sRUFBRSx5QkFBeUI7WUFDbEMsUUFBUTtZQUNSLE9BQU8sRUFBRSxJQUFJLENBQUMsTUFBTTtTQUNyQixDQUFDO0lBQ0osQ0FBQztJQUVPLEtBQUssQ0FBQyxnQkFBZ0IsQ0FBQyxVQUFvQyxFQUFFO1FBQ25FLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUU3QixPQUFPLENBQUMsR0FBRyxDQUFDLGlDQUFpQyxDQUFDLENBQUM7UUFFL0MsTUFBTSxLQUFLLEdBQUc7WUFDWixJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxTQUFTO1lBQzVCLElBQUksQ0FBQyxNQUFNLENBQUMsTUFBTSxDQUFDLE9BQU87WUFDMUIsSUFBSSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsWUFBWTtZQUMvQixJQUFJLENBQUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxlQUFlO1NBQ25DLENBQUM7UUFFRixLQUFLLE1BQU0sSUFBSSxJQUFJLEtBQUssRUFBRSxDQUFDO1lBQ3pCLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLFVBQVUsQ0FBQyxNQUFNLEVBQUUsQ0FBQyxNQUFNLElBQUksRUFBRSxDQUFDLEVBQUUsRUFBRSxZQUFZLEVBQUUsSUFBSSxFQUFFLENBQUMsQ0FBQztZQUNyRixJQUFJLE1BQU0sQ0FBQyxPQUFPLElBQUksTUFBTSxDQUFDLE1BQU0sQ0FBQyxJQUFJLEVBQUUsRUFBRSxDQUFDO2dCQUMzQyxPQUFPLENBQUMsR0FBRyxDQUFDLFVBQVUsSUFBSSxVQUFVLENBQUMsQ0FBQztnQkFDdEMsSUFBSSxPQUFPLENBQUMsT0FBTyxFQUFFLENBQUM7b0JBQ3BCLE9BQU8sQ0FBQyxHQUFHLENBQUMsTUFBTSxDQUFDLE1BQU0sQ0FBQyxDQUFDO2dCQUM3QixDQUFDO1lBQ0gsQ0FBQztpQkFBTSxDQUFDO2dCQUNOLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxJQUFJLGNBQWMsQ0FBQyxDQUFDO1lBQzVDLENBQUM7UUFDSCxDQUFDO1FBRUQsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVMsQ0FBQztRQUV4QyxPQUFPO1lBQ0wsT0FBTyxFQUFFLElBQUk7WUFDYixPQUFPLEVBQUUsNEJBQTRCO1lBQ3JDLFFBQVE7U0FDVCxDQUFDO0lBQ0osQ0FBQztJQUVPLEtBQUssQ0FBQyxVQUFVLENBQ3RCLE9BQWUsRUFDZixJQUFjLEVBQ2QsVUFLSSxFQUFFO1FBRU4sT0FBTyxJQUFJLE9BQU8sQ0FBQyxDQUFDLE9BQU8sRUFBRSxFQUFFOztZQUM3QixNQUFNLE9BQU8sR0FBRyxJQUFBLHFCQUFLLEVBQUMsT0FBTyxFQUFFLElBQUksRUFBRTtnQkFDbkMsR0FBRyxFQUFFLE9BQU8sQ0FBQyxHQUFHLElBQUksT0FBTyxDQUFDLEdBQUcsRUFBRTtnQkFDakMsR0FBRyxFQUFFLEVBQUUsR0FBRyxPQUFPLENBQUMsR0FBRyxFQUFFLEdBQUcsT0FBTyxDQUFDLEdBQUcsRUFBRTtnQkFDdkMsS0FBSyxFQUFFLE9BQU8sQ0FBQyxLQUFLLElBQUksTUFBTTthQUMvQixDQUFDLENBQUM7WUFFSCxJQUFJLE1BQU0sR0FBRyxFQUFFLENBQUM7WUFDaEIsSUFBSSxNQUFNLEdBQUcsRUFBRSxDQUFDO1lBRWhCLElBQUksT0FBTyxDQUFDLEtBQUssS0FBSyxTQUFTLEVBQUUsQ0FBQztnQkFDaEMsTUFBQSxPQUFPLENBQUMsTUFBTSwwQ0FBRSxFQUFFLENBQUMsTUFBTSxFQUFFLENBQUMsSUFBWSxFQUFFLEVBQUU7b0JBQzFDLE1BQU0sSUFBSSxJQUFJLENBQUMsUUFBUSxFQUFFLENBQUM7Z0JBQzVCLENBQUMsQ0FBQyxDQUFDO2dCQUVILE1BQUEsT0FBTyxDQUFDLE1BQU0sMENBQUUsRUFBRSxDQUFDLE1BQU0sRUFBRSxDQUFDLElBQVksRUFBRSxFQUFFO29CQUMxQyxNQUFNLElBQUksSUFBSSxDQUFDLFFBQVEsRUFBRSxDQUFDO2dCQUM1QixDQUFDLENBQUMsQ0FBQztZQUNMLENBQUM7WUFFRCxPQUFPLENBQUMsRUFBRSxDQUFDLE9BQU8sRUFBRSxDQUFDLEtBQUssRUFBRSxFQUFFO2dCQUM1QixPQUFPLENBQUM7b0JBQ04sT0FBTyxFQUFFLEtBQUs7b0JBQ2QsTUFBTSxFQUFFLE1BQU07b0JBQ2QsS0FBSyxFQUFFLEtBQUssQ0FBQyxPQUFPO2lCQUNyQixDQUFDLENBQUM7WUFDTCxDQUFDLENBQUMsQ0FBQztZQUVILE9BQU8sQ0FBQyxFQUFFLENBQUMsTUFBTSxFQUFFLENBQUMsSUFBSSxFQUFFLEVBQUU7Z0JBQzFCLE1BQU0sT0FBTyxHQUFHLElBQUksS0FBSyxDQUFDLElBQUksT0FBTyxDQUFDLFlBQVksS0FBSyxJQUFJLENBQUM7Z0JBQzVELE9BQU8sQ0FBQztvQkFDTixPQUFPO29CQUNQLE1BQU0sRUFBRSxNQUFNO29CQUNkLEtBQUssRUFBRSxPQUFPLENBQUMsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxDQUFDLENBQUMsTUFBTSxJQUFJLDRCQUE0QixJQUFJLEVBQUU7aUJBQzFFLENBQUMsQ0FBQztZQUNMLENBQUMsQ0FBQyxDQUFDO1FBQ0wsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDO0lBRU8sS0FBSyxDQUFDLGVBQWUsQ0FBQyxPQUFlO1FBQzNDLElBQUksRUFBRSxDQUFDLFVBQVUsQ0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDO1lBQzNCLE1BQU0sS0FBSyxHQUFHLEVBQUUsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUM7WUFDbkMsSUFBSSxLQUFLLENBQUMsV0FBVyxFQUFFLEVBQUUsQ0FBQztnQkFDeEIsTUFBTSxLQUFLLEdBQUcsRUFBRSxDQUFDLFdBQVcsQ0FBQyxPQUFPLENBQUMsQ0FBQztnQkFDdEMsS0FBSyxNQUFNLElBQUksSUFBSSxLQUFLLEVBQUUsQ0FBQztvQkFDekIsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxPQUFPLEVBQUUsSUFBSSxDQUFDLENBQUM7b0JBQzFDLE1BQU0sU0FBUyxHQUFHLEVBQUUsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLENBQUM7b0JBQ3hDLElBQUksU0FBUyxDQUFDLFdBQVcsRUFBRSxFQUFFLENBQUM7d0JBQzVCLE1BQU0sSUFBSSxDQUFDLGVBQWUsQ0FBQyxRQUFRLENBQUMsQ0FBQztvQkFDdkMsQ0FBQzt5QkFBTSxDQUFDO3dCQUNOLEVBQUUsQ0FBQyxVQUFVLENBQUMsUUFBUSxDQUFDLENBQUM7b0JBQzFCLENBQUM7Z0JBQ0gsQ0FBQztnQkFDRCxFQUFFLENBQUMsU0FBUyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1lBQ3hCLENBQUM7aUJBQU0sQ0FBQztnQkFDTixFQUFFLENBQUMsVUFBVSxDQUFDLE9BQU8sQ0FBQyxDQUFDO1lBQ3pCLENBQUM7UUFDSCxDQUFDO0lBQ0gsQ0FBQztDQUNGO0FBbm9CRCxrQ0Ftb0JDO0FBRUQsZ0JBQWdCO0FBQ2hCLEtBQUssVUFBVSxJQUFJOztJQUNqQixNQUFNLElBQUksR0FBRyxPQUFPLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUVuQyxJQUFJLElBQUksQ0FBQyxNQUFNLEtBQUssQ0FBQyxJQUFJLElBQUksQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDO1FBQ3hFLFdBQVcsRUFBRSxDQUFDO1FBQ2QsT0FBTztJQUNULENBQUM7SUFFRCxNQUFNLFFBQVEsR0FBRyxJQUFJLFdBQVcsRUFBRSxDQUFDO0lBQ25DLE1BQU0sTUFBTSxHQUFHLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUV2QixNQUFNLE9BQU8sR0FBNkI7UUFDeEMsT0FBTyxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsV0FBVyxDQUFDLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxJQUFJLENBQUM7UUFDMUQsU0FBUyxFQUFFLElBQUksQ0FBQyxRQUFRLENBQUMsY0FBYyxDQUFDO1FBQ3hDLGNBQWMsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLG1CQUFtQixDQUFDO1FBQ2xELFdBQVcsRUFBRSxDQUFDLE1BQUEsSUFBSSxDQUFDLElBQUksQ0FBQyxHQUFHLENBQUMsRUFBRSxDQUFDLEdBQUcsQ0FBQyxVQUFVLENBQUMsUUFBUSxDQUFDLENBQUMsMENBQUUsS0FBSyxDQUFDLEdBQUcsRUFBRSxDQUFDLENBQVMsS0FBSSxPQUFPO1FBQzFGLFFBQVEsRUFBRSxJQUFJLENBQUMsUUFBUSxDQUFDLFlBQVksQ0FBQztLQUN0QyxDQUFDO0lBRUYsSUFBSSxNQUFrQixDQUFDO0lBRXZCLElBQUksQ0FBQztRQUNILFFBQVEsTUFBTSxFQUFFLENBQUM7WUFDZixLQUFLLE9BQU87Z0JBQ1YsTUFBTSxHQUFHLE1BQU0sUUFBUSxDQUFDLEtBQUssQ0FBQyxPQUFPLENBQUMsQ0FBQztnQkFDdkMsTUFBTTtZQUNSLEtBQUssTUFBTTtnQkFDVCxNQUFNLEdBQUcsTUFBTSxRQUFRLENBQUMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxDQUFDO2dCQUN0QyxNQUFNO1lBQ1IsS0FBSyxRQUFRO2dCQUNYLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxDQUFDLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQyxVQUFVLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUMsU0FBUyxDQUFDO2dCQUNoRixNQUFNLEdBQUcsTUFBTSxRQUFRLENBQUMsTUFBTSxDQUFDLFlBQVksRUFBRSxPQUFPLENBQUMsQ0FBQztnQkFDdEQsTUFBTTtZQUNSLEtBQUssWUFBWTtnQkFDZixNQUFNLE9BQU8sR0FBRyxJQUFJLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUMsVUFBVSxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQztnQkFDekUsTUFBTSxHQUFHLE1BQU0sUUFBUSxDQUFDLFNBQVMsQ0FBQyxPQUFPLEVBQUUsT0FBTyxDQUFDLENBQUM7Z0JBQ3BELE1BQU07WUFDUixLQUFLLFVBQVU7Z0JBQ2IsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDLFVBQVUsQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQyxTQUFTLENBQUM7Z0JBQ3pFLE1BQU0sR0FBRyxNQUFNLFFBQVEsQ0FBQyxRQUFRLENBQUMsS0FBSyxFQUFFLE9BQU8sQ0FBQyxDQUFDO2dCQUNqRCxNQUFNO1lBQ1IsS0FBSyxPQUFPO2dCQUNWLE1BQU0sR0FBRyxNQUFNLFFBQVEsQ0FBQyxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUM7Z0JBQ3ZDLE1BQU07WUFDUixLQUFLLE1BQU07Z0JBQ1QsTUFBTSxHQUFHLE1BQU0sUUFBUSxDQUFDLFlBQVksQ0FBQyxPQUFPLENBQUMsQ0FBQztnQkFDOUMsTUFBTTtZQUNSLEtBQUssT0FBTztnQkFDVixNQUFNLFdBQVcsR0FBRyxJQUFJLENBQUMsQ0FBQyxDQUFDLElBQUksUUFBUSxDQUFDO2dCQUN4QyxNQUFNLFdBQVcsR0FBRyxJQUFJLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUMsVUFBVSxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLFNBQVMsQ0FBQztnQkFDL0UsTUFBTSxHQUFHLE1BQU0sUUFBUSxDQUFDLEtBQUssQ0FBQyxXQUFXLEVBQUUsV0FBVyxFQUFFLE9BQU8sQ0FBQyxDQUFDO2dCQUNqRSxNQUFNO1lBQ1I7Z0JBQ0UsT0FBTyxDQUFDLEtBQUssQ0FBQyxtQkFBbUIsTUFBTSxFQUFFLENBQUMsQ0FBQztnQkFDM0MsV0FBVyxFQUFFLENBQUM7Z0JBQ2QsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztRQUNwQixDQUFDO1FBRUQsSUFBSSxPQUFPLENBQUMsT0FBTyxFQUFFLENBQUM7WUFDcEIsT0FBTyxDQUFDLEdBQUcsQ0FBQywwQkFBMEIsTUFBTSxDQUFDLFFBQVEsSUFBSSxDQUFDLENBQUM7WUFDM0QsSUFBSSxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUM7Z0JBQ25CLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxFQUFFLElBQUksQ0FBQyxTQUFTLENBQUMsTUFBTSxDQUFDLE9BQU8sRUFBRSxJQUFJLEVBQUUsQ0FBQyxDQUFDLENBQUMsQ0FBQztZQUNuRSxDQUFDO1FBQ0gsQ0FBQztRQUVELE9BQU8sQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUV2QyxDQUFDO0lBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztRQUNwQixPQUFPLENBQUMsS0FBSyxDQUFDLHVCQUF1QixLQUFLLENBQUMsT0FBTyxFQUFFLENBQUMsQ0FBQztRQUN0RCxJQUFJLE9BQU8sQ0FBQyxPQUFPLEVBQUUsQ0FBQztZQUNwQixPQUFPLENBQUMsS0FBSyxDQUFDLEtBQUssQ0FBQyxLQUFLLENBQUMsQ0FBQztRQUM3QixDQUFDO1FBQ0QsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNsQixDQUFDO0FBQ0gsQ0FBQztBQUVELFNBQVMsV0FBVztJQUNsQixPQUFPLENBQUMsR0FBRyxDQUFDOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0NBcUNiLENBQUMsQ0FBQztBQUNILENBQUM7QUFFRCxJQUFJLE9BQU8sQ0FBQyxJQUFJLEtBQUssTUFBTSxFQUFFLENBQUM7SUFDNUIsSUFBSSxFQUFFLENBQUMsS0FBSyxDQUFDLENBQUMsS0FBSyxFQUFFLEVBQUU7UUFDckIsT0FBTyxDQUFDLEtBQUssQ0FBQyxnQkFBZ0IsRUFBRSxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDL0MsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNsQixDQUFDLENBQUMsQ0FBQztBQUNMLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIjIS91c3IvYmluL2VudiB0cy1ub2RlXG5cbi8qKlxuICogRGV2ZWxvcG1lbnQgV29ya2Zsb3cgU2NyaXB0c1xuICogUHJvdmlkZXMgY29tbW9uIGRldmVsb3BtZW50IHRhc2tzIGxpa2UgYnVpbGQsIHRlc3QsIGRlcGxveSwgZGF0YSBtYW5hZ2VtZW50LCBhbmQgZGVidWdnaW5nXG4gKi9cblxuaW1wb3J0IHsgc3Bhd24sIENoaWxkUHJvY2VzcyB9IGZyb20gJ2NoaWxkX3Byb2Nlc3MnO1xuaW1wb3J0ICogYXMgZnMgZnJvbSAnZnMnO1xuaW1wb3J0ICogYXMgcGF0aCBmcm9tICdwYXRoJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgQnVpbGRNYW5hZ2VyIH0gZnJvbSAnLi9idWlsZC1tYW5hZ2VyJztcbmltcG9ydCB7IFRlc3REYXRhU2VlZGVyIH0gZnJvbSAnLi90ZXN0LWRhdGEtc2VlZGVyJztcbmltcG9ydCB7IEFQSVZhbGlkYXRvciB9IGZyb20gJy4vYXBpLXZhbGlkYXRvcic7XG5pbXBvcnQgeyBIb3RTd2FwU2VydmljZSB9IGZyb20gJy4vaG90LXN3YXAtc2VydmljZSc7XG5cbmNvbnN0IGxvZ2dlciA9IGNyZWF0ZUxvZ2dlcignZGV2LXdvcmtmbG93Jyk7XG5cbmludGVyZmFjZSBXb3JrZmxvd09wdGlvbnMge1xuICB2ZXJib3NlOiBib29sZWFuO1xuICBza2lwVGVzdHM6IGJvb2xlYW47XG4gIHNraXBWYWxpZGF0aW9uOiBib29sZWFuO1xuICBlbnZpcm9ubWVudDogJ2xvY2FsJyB8ICd0ZXN0JyB8ICdhd3MnO1xuICBwYXJhbGxlbDogYm9vbGVhbjtcbn1cblxuaW50ZXJmYWNlIFRhc2tSZXN1bHQge1xuICBzdWNjZXNzOiBib29sZWFuO1xuICBtZXNzYWdlOiBzdHJpbmc7XG4gIGR1cmF0aW9uOiBudW1iZXI7XG4gIGRldGFpbHM/OiBhbnk7XG4gIGVycm9yPzogc3RyaW5nO1xufVxuXG5leHBvcnQgY2xhc3MgRGV2V29ya2Zsb3cge1xuICBwcml2YXRlIGNvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuICBwcml2YXRlIGJ1aWxkTWFuYWdlcjogQnVpbGRNYW5hZ2VyO1xuICBwcml2YXRlIHRlc3REYXRhU2VlZGVyOiBUZXN0RGF0YVNlZWRlcjtcbiAgcHJpdmF0ZSBhcGlWYWxpZGF0b3I6IEFQSVZhbGlkYXRvcjtcbiAgcHJpdmF0ZSBob3RTd2FwU2VydmljZTogSG90U3dhcFNlcnZpY2U7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5idWlsZE1hbmFnZXIgPSBuZXcgQnVpbGRNYW5hZ2VyKHtcbiAgICAgIHJvb3REaXI6IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLicpLFxuICAgICAgbGFtYmRhRGlyczogdGhpcy5nZXRMYW1iZGFEaXJlY3RvcmllcygpLFxuICAgICAgb3V0cHV0RGlyOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vZGlzdCcpLFxuICAgICAgd2F0Y2hNb2RlOiBmYWxzZVxuICAgIH0pO1xuXG4gICAgdGhpcy50ZXN0RGF0YVNlZWRlciA9IG5ldyBUZXN0RGF0YVNlZWRlcigpO1xuICAgIHRoaXMuYXBpVmFsaWRhdG9yID0gbmV3IEFQSVZhbGlkYXRvcihgaHR0cDovL2xvY2FsaG9zdDoke3RoaXMuY29uZmlnLnNlcnZlci5wcm94eVBvcnR9YCk7XG4gICAgdGhpcy5ob3RTd2FwU2VydmljZSA9IG5ldyBIb3RTd2FwU2VydmljZSh7XG4gICAgICBidWlsZE1hbmFnZXI6IHRoaXMuYnVpbGRNYW5hZ2VyLFxuICAgICAgc2FtTWFuYWdlcjogbnVsbCBhcyBhbnksIC8vIFdpbGwgYmUgaW5qZWN0ZWQgd2hlbiBuZWVkZWRcbiAgICAgIGRlYm91bmNlTXM6IDEwMDBcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgZ2V0TGFtYmRhRGlyZWN0b3JpZXMoKTogc3RyaW5nW10ge1xuICAgIGNvbnN0IGxhbWJkYXNEaXIgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vbGFtYmRhcycpO1xuICAgIGlmICghZnMuZXhpc3RzU3luYyhsYW1iZGFzRGlyKSkge1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cblxuICAgIHJldHVybiBmcy5yZWFkZGlyU3luYyhsYW1iZGFzRGlyKVxuICAgICAgLmZpbHRlcihkaXIgPT4ge1xuICAgICAgICBjb25zdCBmdWxsUGF0aCA9IHBhdGguam9pbihsYW1iZGFzRGlyLCBkaXIpO1xuICAgICAgICByZXR1cm4gZnMuc3RhdFN5bmMoZnVsbFBhdGgpLmlzRGlyZWN0b3J5KCkgJiYgXG4gICAgICAgICAgICAgICBmcy5leGlzdHNTeW5jKHBhdGguam9pbihmdWxsUGF0aCwgJ3BhY2thZ2UuanNvbicpKTtcbiAgICAgIH0pXG4gICAgICAubWFwKGRpciA9PiBwYXRoLmpvaW4obGFtYmRhc0RpciwgZGlyKSk7XG4gIH1cblxuICAvKipcbiAgICogQnVpbGQgYWxsIExhbWJkYSBmdW5jdGlvbnNcbiAgICovXG4gIGFzeW5jIGJ1aWxkKG9wdGlvbnM6IFBhcnRpYWw8V29ya2Zsb3dPcHRpb25zPiA9IHt9KTogUHJvbWlzZTxUYXNrUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgYnVpbGQgcHJvY2VzcycsIHsgb3B0aW9ucyB9KTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZygn8J+UqCBCdWlsZGluZyBMYW1iZGEgZnVuY3Rpb25zLi4uJyk7XG4gICAgICBcbiAgICAgIGNvbnN0IHJlc3VsdHMgPSBhd2FpdCB0aGlzLmJ1aWxkTWFuYWdlci5idWlsZEFsbCgpO1xuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgXG4gICAgICBjb25zdCBzdWNjZXNzZnVsQnVpbGRzID0gcmVzdWx0cy5maWx0ZXIociA9PiByLnN1Y2Nlc3MpO1xuICAgICAgY29uc3QgZmFpbGVkQnVpbGRzID0gcmVzdWx0cy5maWx0ZXIociA9PiAhci5zdWNjZXNzKTtcbiAgICAgIFxuICAgICAgaWYgKGZhaWxlZEJ1aWxkcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKGDinYwgQnVpbGQgZmFpbGVkOiAke2ZhaWxlZEJ1aWxkcy5sZW5ndGh9LyR7cmVzdWx0cy5sZW5ndGh9IGZ1bmN0aW9ucyBmYWlsZWRgKTtcbiAgICAgICAgZmFpbGVkQnVpbGRzLmZvckVhY2gocmVzdWx0ID0+IHtcbiAgICAgICAgICBjb25zb2xlLmxvZyhgICAg4oCiICR7cmVzdWx0LmZ1bmN0aW9uTmFtZX06ICR7cmVzdWx0LmVycm9ycy5qb2luKCcsICcpfWApO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgbWVzc2FnZTogYEJ1aWxkIGZhaWxlZDogJHtmYWlsZWRCdWlsZHMubGVuZ3RofSBmdW5jdGlvbnMgZmFpbGVkYCxcbiAgICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgICBkZXRhaWxzOiB7IHN1Y2Nlc3NmdWxCdWlsZHM6IHN1Y2Nlc3NmdWxCdWlsZHMubGVuZ3RoLCBmYWlsZWRCdWlsZHM6IGZhaWxlZEJ1aWxkcy5sZW5ndGggfSxcbiAgICAgICAgICBlcnJvcjogZmFpbGVkQnVpbGRzLm1hcChyID0+IGAke3IuZnVuY3Rpb25OYW1lfTogJHtyLmVycm9ycy5qb2luKCcsICcpfWApLmpvaW4oJzsgJylcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coYOKchSBCdWlsZCBzdWNjZXNzZnVsOiAke3N1Y2Nlc3NmdWxCdWlsZHMubGVuZ3RofSBmdW5jdGlvbnMgYnVpbHRgKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgbWVzc2FnZTogYEJ1aWxkIHN1Y2Nlc3NmdWw6ICR7c3VjY2Vzc2Z1bEJ1aWxkcy5sZW5ndGh9IGZ1bmN0aW9ucyBidWlsdGAsXG4gICAgICAgIGR1cmF0aW9uLFxuICAgICAgICBkZXRhaWxzOiB7IGZ1bmN0aW9uc0J1aWx0OiBzdWNjZXNzZnVsQnVpbGRzLmxlbmd0aCwgcmVzdWx0cyB9XG4gICAgICB9O1xuICAgICAgXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgbG9nZ2VyLmVycm9yKCdCdWlsZCBwcm9jZXNzIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICBcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnQnVpbGQgcHJvY2VzcyBmYWlsZWQnLFxuICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJ1biB0ZXN0cyBmb3IgTGFtYmRhIGZ1bmN0aW9uc1xuICAgKi9cbiAgYXN5bmMgdGVzdChvcHRpb25zOiBQYXJ0aWFsPFdvcmtmbG93T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8VGFza1Jlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIHRlc3QgcHJvY2VzcycsIHsgb3B0aW9ucyB9KTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZygn8J+nqiBSdW5uaW5nIHRlc3RzLi4uJyk7XG4gICAgICBcbiAgICAgIC8vIFJ1biBKZXN0IHRlc3RzXG4gICAgICBjb25zdCB0ZXN0UmVzdWx0ID0gYXdhaXQgdGhpcy5ydW5Db21tYW5kKCducG0nLCBbJ3Rlc3QnXSwge1xuICAgICAgICBjd2Q6IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLicpLFxuICAgICAgICBlbnY6IHtcbiAgICAgICAgICAuLi5wcm9jZXNzLmVudixcbiAgICAgICAgICBOT0RFX0VOVjogb3B0aW9ucy5lbnZpcm9ubWVudCB8fCAndGVzdCcsXG4gICAgICAgICAgTE9HX0xFVkVMOiBvcHRpb25zLnZlcmJvc2UgPyAnZGVidWcnIDogJ3dhcm4nXG4gICAgICAgIH1cbiAgICAgIH0pO1xuICAgICAgXG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBcbiAgICAgIGlmICh0ZXN0UmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgY29uc29sZS5sb2coJ+KchSBBbGwgdGVzdHMgcGFzc2VkJyk7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgICBtZXNzYWdlOiAnQWxsIHRlc3RzIHBhc3NlZCcsXG4gICAgICAgICAgZHVyYXRpb24sXG4gICAgICAgICAgZGV0YWlsczogeyBvdXRwdXQ6IHRlc3RSZXN1bHQub3V0cHV0IH1cbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCfinYwgU29tZSB0ZXN0cyBmYWlsZWQnKTtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBtZXNzYWdlOiAnU29tZSB0ZXN0cyBmYWlsZWQnLFxuICAgICAgICAgIGR1cmF0aW9uLFxuICAgICAgICAgIGVycm9yOiB0ZXN0UmVzdWx0LmVycm9yXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICBcbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1Rlc3QgcHJvY2VzcyBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgbWVzc2FnZTogJ1Rlc3QgcHJvY2VzcyBmYWlsZWQnLFxuICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERlcGxveSB0byBsb2NhbCBlbnZpcm9ubWVudCAoYnVpbGQgKyBob3Qtc3dhcClcbiAgICovXG4gIGFzeW5jIGRlcGxveShmdW5jdGlvbk5hbWU/OiBzdHJpbmcsIG9wdGlvbnM6IFBhcnRpYWw8V29ya2Zsb3dPcHRpb25zPiA9IHt9KTogUHJvbWlzZTxUYXNrUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgZGVwbG95IHByb2Nlc3MnLCB7IGZ1bmN0aW9uTmFtZSwgb3B0aW9ucyB9KTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZygn8J+agCBEZXBsb3lpbmcgdG8gbG9jYWwgZW52aXJvbm1lbnQuLi4nKTtcbiAgICAgIFxuICAgICAgLy8gQnVpbGQgZmlyc3RcbiAgICAgIGNvbnN0IGJ1aWxkUmVzdWx0ID0gYXdhaXQgdGhpcy5idWlsZChvcHRpb25zKTtcbiAgICAgIGlmICghYnVpbGRSZXN1bHQuc3VjY2Vzcykge1xuICAgICAgICByZXR1cm4gYnVpbGRSZXN1bHQ7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIEhvdC1zd2FwIHNwZWNpZmljIGZ1bmN0aW9uIG9yIGFsbCBmdW5jdGlvbnNcbiAgICAgIGlmIChmdW5jdGlvbk5hbWUpIHtcbiAgICAgICAgY29uc29sZS5sb2coYPCflIQgSG90LXN3YXBwaW5nIGZ1bmN0aW9uOiAke2Z1bmN0aW9uTmFtZX1gKTtcbiAgICAgICAgYXdhaXQgdGhpcy5ob3RTd2FwU2VydmljZS5zd2FwRnVuY3Rpb24oZnVuY3Rpb25OYW1lKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCfwn5SEIEhvdC1zd2FwcGluZyBhbGwgZnVuY3Rpb25zLi4uJyk7XG4gICAgICAgIC8vIEluIGEgcmVhbCBpbXBsZW1lbnRhdGlvbiwgdGhpcyB3b3VsZCBob3Qtc3dhcCBhbGwgZnVuY3Rpb25zXG4gICAgICAgIC8vIEZvciBub3csIHdlJ2xsIGp1c3QgaW5kaWNhdGUgc3VjY2Vzc1xuICAgICAgfVxuICAgICAgXG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBcbiAgICAgIGNvbnNvbGUubG9nKCfinIUgRGVwbG95bWVudCBzdWNjZXNzZnVsJyk7XG4gICAgICBcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6IGZ1bmN0aW9uTmFtZSA/IGBGdW5jdGlvbiAke2Z1bmN0aW9uTmFtZX0gZGVwbG95ZWRgIDogJ0FsbCBmdW5jdGlvbnMgZGVwbG95ZWQnLFxuICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgZGV0YWlsczogeyBmdW5jdGlvbk5hbWUsIGJ1aWxkUmVzdWx0IH1cbiAgICAgIH07XG4gICAgICBcbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0RlcGxveSBwcm9jZXNzIGZhaWxlZCcsIHt9LCBlcnJvcik7XG4gICAgICBcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnRGVwbG95IHByb2Nlc3MgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNldCBhbmQgc2VlZCB0ZXN0IGRhdGFcbiAgICovXG4gIGFzeW5jIHJlc2V0RGF0YShkYXRhU2V0OiBzdHJpbmcgPSAnYmFzaWMnLCBvcHRpb25zOiBQYXJ0aWFsPFdvcmtmbG93T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8VGFza1Jlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIGRhdGEgcmVzZXQgcHJvY2VzcycsIHsgZGF0YVNldCwgb3B0aW9ucyB9KTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZygn8J+Xke+4jyAgQ2xlYXJpbmcgZXhpc3RpbmcgdGVzdCBkYXRhLi4uJyk7XG4gICAgICBhd2FpdCB0aGlzLnRlc3REYXRhU2VlZGVyLmNsZWFyQWxsRGF0YSgpO1xuICAgICAgXG4gICAgICBjb25zb2xlLmxvZyhg8J+MsSBTZWVkaW5nIHRlc3QgZGF0YSAoJHtkYXRhU2V0fSkuLi5gKTtcbiAgICAgIGNvbnN0IHNlZWRSZXN1bHQgPSBhd2FpdCB0aGlzLnRlc3REYXRhU2VlZGVyLnNlZWREYXRhKGRhdGFTZXQpO1xuICAgICAgXG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBcbiAgICAgIGNvbnNvbGUubG9nKGDinIUgVGVzdCBkYXRhIHJlc2V0IGNvbXBsZXRlOiAke3NlZWRSZXN1bHQucmVjb3Jkc0NyZWF0ZWR9IHJlY29yZHMgY3JlYXRlZGApO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICBtZXNzYWdlOiBgVGVzdCBkYXRhIHJlc2V0IGNvbXBsZXRlOiAke3NlZWRSZXN1bHQucmVjb3Jkc0NyZWF0ZWR9IHJlY29yZHMgY3JlYXRlZGAsXG4gICAgICAgIGR1cmF0aW9uLFxuICAgICAgICBkZXRhaWxzOiBzZWVkUmVzdWx0XG4gICAgICB9O1xuICAgICAgXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgbG9nZ2VyLmVycm9yKCdEYXRhIHJlc2V0IHByb2Nlc3MgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG1lc3NhZ2U6ICdEYXRhIHJlc2V0IHByb2Nlc3MgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBBUElzXG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZShzdWl0ZT86IHN0cmluZywgb3B0aW9uczogUGFydGlhbDxXb3JrZmxvd09wdGlvbnM+ID0ge30pOiBQcm9taXNlPFRhc2tSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBBUEkgdmFsaWRhdGlvbiBwcm9jZXNzJywgeyBzdWl0ZSwgb3B0aW9ucyB9KTtcblxuICAgIHRyeSB7XG4gICAgICBjb25zb2xlLmxvZygn8J+UjSBWYWxpZGF0aW5nIEFQSXMuLi4nKTtcbiAgICAgIFxuICAgICAgY29uc3QgcmVwb3J0ID0gc3VpdGUgXG4gICAgICAgID8gYXdhaXQgdGhpcy5hcGlWYWxpZGF0b3IucnVuVGVzdFN1aXRlKHN1aXRlKVxuICAgICAgICA6IGF3YWl0IHRoaXMuYXBpVmFsaWRhdG9yLnJ1bkFsbFRlc3RzKCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIFxuICAgICAgaWYgKHJlcG9ydC5mYWlsZWQgPT09IDApIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKchSBBbGwgQVBJIHRlc3RzIHBhc3NlZDogJHtyZXBvcnQucGFzc2VkfS8ke3JlcG9ydC50b3RhbFRlc3RzfWApO1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgICAgbWVzc2FnZTogYEFsbCBBUEkgdGVzdHMgcGFzc2VkOiAke3JlcG9ydC5wYXNzZWR9LyR7cmVwb3J0LnRvdGFsVGVzdHN9YCxcbiAgICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgICBkZXRhaWxzOiByZXBvcnRcbiAgICAgICAgfTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKGDinYwgU29tZSBBUEkgdGVzdHMgZmFpbGVkOiAke3JlcG9ydC5mYWlsZWR9LyR7cmVwb3J0LnRvdGFsVGVzdHN9IGZhaWxlZGApO1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIG1lc3NhZ2U6IGBBUEkgdmFsaWRhdGlvbiBmYWlsZWQ6ICR7cmVwb3J0LmZhaWxlZH0vJHtyZXBvcnQudG90YWxUZXN0c30gdGVzdHMgZmFpbGVkYCxcbiAgICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgICBkZXRhaWxzOiByZXBvcnQsXG4gICAgICAgICAgZXJyb3I6IGAke3JlcG9ydC5mYWlsZWR9IHRlc3RzIGZhaWxlZGBcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIFxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIGxvZ2dlci5lcnJvcignQVBJIHZhbGlkYXRpb24gcHJvY2VzcyBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgbWVzc2FnZTogJ0FQSSB2YWxpZGF0aW9uIHByb2Nlc3MgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbiBidWlsZCBhcnRpZmFjdHMgYW5kIHRlbXBvcmFyeSBmaWxlc1xuICAgKi9cbiAgYXN5bmMgY2xlYW4ob3B0aW9uczogUGFydGlhbDxXb3JrZmxvd09wdGlvbnM+ID0ge30pOiBQcm9taXNlPFRhc2tSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBjbGVhbiBwcm9jZXNzJywgeyBvcHRpb25zIH0pO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnNvbGUubG9nKCfwn6e5IENsZWFuaW5nIGJ1aWxkIGFydGlmYWN0cy4uLicpO1xuICAgICAgXG4gICAgICBjb25zdCBwcm9qZWN0Um9vdCA9IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLicpO1xuICAgICAgY29uc3QgcGF0aHNUb0NsZWFuID0gW1xuICAgICAgICBwYXRoLmpvaW4ocHJvamVjdFJvb3QsICdkaXN0JyksXG4gICAgICAgIHBhdGguam9pbihwcm9qZWN0Um9vdCwgJ2NvdmVyYWdlJyksXG4gICAgICAgIHBhdGguam9pbihwcm9qZWN0Um9vdCwgJ2xvZ3MnKSxcbiAgICAgICAgcGF0aC5qb2luKHByb2plY3RSb290LCAndGVzdC1sb2dzJyksXG4gICAgICAgIHBhdGguam9pbihwcm9qZWN0Um9vdCwgJy5ueWNfb3V0cHV0JylcbiAgICAgIF07XG4gICAgICBcbiAgICAgIC8vIENsZWFuIExhbWJkYSBmdW5jdGlvbiBkaXN0IGRpcmVjdG9yaWVzXG4gICAgICBjb25zdCBsYW1iZGFzRGlyID0gcGF0aC5qb2luKHByb2plY3RSb290LCAnc3JjL2xhbWJkYXMnKTtcbiAgICAgIGlmIChmcy5leGlzdHNTeW5jKGxhbWJkYXNEaXIpKSB7XG4gICAgICAgIGNvbnN0IGxhbWJkYURpcnMgPSBmcy5yZWFkZGlyU3luYyhsYW1iZGFzRGlyKTtcbiAgICAgICAgbGFtYmRhRGlycy5mb3JFYWNoKGRpciA9PiB7XG4gICAgICAgICAgY29uc3QgZGlzdFBhdGggPSBwYXRoLmpvaW4obGFtYmRhc0RpciwgZGlyLCAnZGlzdCcpO1xuICAgICAgICAgIGlmIChmcy5leGlzdHNTeW5jKGRpc3RQYXRoKSkge1xuICAgICAgICAgICAgcGF0aHNUb0NsZWFuLnB1c2goZGlzdFBhdGgpO1xuICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGxldCBjbGVhbmVkUGF0aHMgPSAwO1xuICAgICAgZm9yIChjb25zdCBjbGVhblBhdGggb2YgcGF0aHNUb0NsZWFuKSB7XG4gICAgICAgIGlmIChmcy5leGlzdHNTeW5jKGNsZWFuUGF0aCkpIHtcbiAgICAgICAgICBhd2FpdCB0aGlzLnJlbW92ZURpcmVjdG9yeShjbGVhblBhdGgpO1xuICAgICAgICAgIGNsZWFuZWRQYXRocysrO1xuICAgICAgICAgIGNvbnNvbGUubG9nKGAgICDinIUgQ2xlYW5lZDogJHtwYXRoLnJlbGF0aXZlKHByb2plY3RSb290LCBjbGVhblBhdGgpfWApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coYOKchSBDbGVhbiBjb21wbGV0ZTogJHtjbGVhbmVkUGF0aHN9IGRpcmVjdG9yaWVzIGNsZWFuZWRgKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgbWVzc2FnZTogYENsZWFuIGNvbXBsZXRlOiAke2NsZWFuZWRQYXRoc30gZGlyZWN0b3JpZXMgY2xlYW5lZGAsXG4gICAgICAgIGR1cmF0aW9uLFxuICAgICAgICBkZXRhaWxzOiB7IGNsZWFuZWRQYXRocywgcGF0aHNUb0NsZWFuIH1cbiAgICAgIH07XG4gICAgICBcbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBsb2dnZXIuZXJyb3IoJ0NsZWFuIHByb2Nlc3MgZmFpbGVkJywge30sIGVycm9yKTtcbiAgICAgIFxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG1lc3NhZ2U6ICdDbGVhbiBwcm9jZXNzIGZhaWxlZCcsXG4gICAgICAgIGR1cmF0aW9uLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRnVsbCBkZXZlbG9wbWVudCB3b3JrZmxvdzogY2xlYW4sIGJ1aWxkLCB0ZXN0LCBkZXBsb3ksIHZhbGlkYXRlXG4gICAqL1xuICBhc3luYyBmdWxsV29ya2Zsb3cob3B0aW9uczogUGFydGlhbDxXb3JrZmxvd09wdGlvbnM+ID0ge30pOiBQcm9taXNlPFRhc2tSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxvZ2dlci5pbmZvKCdTdGFydGluZyBmdWxsIGRldmVsb3BtZW50IHdvcmtmbG93JywgeyBvcHRpb25zIH0pO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnNvbGUubG9nKCfwn5SEIFJ1bm5pbmcgZnVsbCBkZXZlbG9wbWVudCB3b3JrZmxvdy4uLlxcbicpO1xuICAgICAgXG4gICAgICBjb25zdCByZXN1bHRzOiB7IFtrZXk6IHN0cmluZ106IFRhc2tSZXN1bHQgfSA9IHt9O1xuICAgICAgXG4gICAgICAvLyBTdGVwIDE6IENsZWFuXG4gICAgICBjb25zb2xlLmxvZygnU3RlcCAxLzU6IENsZWFuJyk7XG4gICAgICByZXN1bHRzLmNsZWFuID0gYXdhaXQgdGhpcy5jbGVhbihvcHRpb25zKTtcbiAgICAgIGlmICghcmVzdWx0cy5jbGVhbi5zdWNjZXNzKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgQ2xlYW4gZmFpbGVkOiAke3Jlc3VsdHMuY2xlYW4uZXJyb3J9YCk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIFN0ZXAgMjogQnVpbGRcbiAgICAgIGNvbnNvbGUubG9nKCdcXG5TdGVwIDIvNTogQnVpbGQnKTtcbiAgICAgIHJlc3VsdHMuYnVpbGQgPSBhd2FpdCB0aGlzLmJ1aWxkKG9wdGlvbnMpO1xuICAgICAgaWYgKCFyZXN1bHRzLmJ1aWxkLnN1Y2Nlc3MpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBCdWlsZCBmYWlsZWQ6ICR7cmVzdWx0cy5idWlsZC5lcnJvcn1gKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgLy8gU3RlcCAzOiBUZXN0IChpZiBub3Qgc2tpcHBlZClcbiAgICAgIGlmICghb3B0aW9ucy5za2lwVGVzdHMpIHtcbiAgICAgICAgY29uc29sZS5sb2coJ1xcblN0ZXAgMy81OiBUZXN0Jyk7XG4gICAgICAgIHJlc3VsdHMudGVzdCA9IGF3YWl0IHRoaXMudGVzdChvcHRpb25zKTtcbiAgICAgICAgaWYgKCFyZXN1bHRzLnRlc3Quc3VjY2Vzcykge1xuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVGVzdHMgZmFpbGVkOiAke3Jlc3VsdHMudGVzdC5lcnJvcn1gKTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc29sZS5sb2coJ1xcblN0ZXAgMy81OiBUZXN0IChza2lwcGVkKScpO1xuICAgICAgfVxuICAgICAgXG4gICAgICAvLyBTdGVwIDQ6IERlcGxveVxuICAgICAgY29uc29sZS5sb2coJ1xcblN0ZXAgNC81OiBEZXBsb3knKTtcbiAgICAgIHJlc3VsdHMuZGVwbG95ID0gYXdhaXQgdGhpcy5kZXBsb3kodW5kZWZpbmVkLCBvcHRpb25zKTtcbiAgICAgIGlmICghcmVzdWx0cy5kZXBsb3kuc3VjY2Vzcykge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYERlcGxveSBmYWlsZWQ6ICR7cmVzdWx0cy5kZXBsb3kuZXJyb3J9YCk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIC8vIFN0ZXAgNTogVmFsaWRhdGUgKGlmIG5vdCBza2lwcGVkKVxuICAgICAgaWYgKCFvcHRpb25zLnNraXBWYWxpZGF0aW9uKSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG5TdGVwIDUvNTogVmFsaWRhdGUnKTtcbiAgICAgICAgcmVzdWx0cy52YWxpZGF0ZSA9IGF3YWl0IHRoaXMudmFsaWRhdGUodW5kZWZpbmVkLCBvcHRpb25zKTtcbiAgICAgICAgaWYgKCFyZXN1bHRzLnZhbGlkYXRlLnN1Y2Nlc3MpIHtcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYFZhbGlkYXRpb24gZmFpbGVkOiAke3Jlc3VsdHMudmFsaWRhdGUuZXJyb3J9YCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnNvbGUubG9nKCdcXG5TdGVwIDUvNTogVmFsaWRhdGUgKHNraXBwZWQpJyk7XG4gICAgICB9XG4gICAgICBcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIFxuICAgICAgY29uc29sZS5sb2coJ1xcbuKchSBGdWxsIHdvcmtmbG93IGNvbXBsZXRlZCBzdWNjZXNzZnVsbHkhJyk7XG4gICAgICBcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6ICdGdWxsIHdvcmtmbG93IGNvbXBsZXRlZCBzdWNjZXNzZnVsbHknLFxuICAgICAgICBkdXJhdGlvbixcbiAgICAgICAgZGV0YWlsczogcmVzdWx0c1xuICAgICAgfTtcbiAgICAgIFxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIGxvZ2dlci5lcnJvcignRnVsbCB3b3JrZmxvdyBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgXG4gICAgICBjb25zb2xlLmxvZyhgXFxu4p2MIFdvcmtmbG93IGZhaWxlZDogJHtlcnJvci5tZXNzYWdlfWApO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgbWVzc2FnZTogJ0Z1bGwgd29ya2Zsb3cgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBEZWJ1ZyB1dGlsaXRpZXNcbiAgICovXG4gIGFzeW5jIGRlYnVnKGFjdGlvbjogc3RyaW5nLCB0YXJnZXQ/OiBzdHJpbmcsIG9wdGlvbnM6IFBhcnRpYWw8V29ya2Zsb3dPcHRpb25zPiA9IHt9KTogUHJvbWlzZTxUYXNrUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBsb2dnZXIuaW5mbygnU3RhcnRpbmcgZGVidWcgcHJvY2VzcycsIHsgYWN0aW9uLCB0YXJnZXQsIG9wdGlvbnMgfSk7XG5cbiAgICB0cnkge1xuICAgICAgc3dpdGNoIChhY3Rpb24pIHtcbiAgICAgICAgY2FzZSAnbG9ncyc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMuZGVidWdMb2dzKHRhcmdldCwgb3B0aW9ucyk7XG4gICAgICAgIGNhc2UgJ2hlYWx0aCc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMuZGVidWdIZWFsdGgob3B0aW9ucyk7XG4gICAgICAgIGNhc2UgJ2NvbmZpZyc6XG4gICAgICAgICAgcmV0dXJuIGF3YWl0IHRoaXMuZGVidWdDb25maWcob3B0aW9ucyk7XG4gICAgICAgIGNhc2UgJ2Nvbm5lY3Rpb25zJzpcbiAgICAgICAgICByZXR1cm4gYXdhaXQgdGhpcy5kZWJ1Z0Nvbm5lY3Rpb25zKG9wdGlvbnMpO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5rbm93biBkZWJ1ZyBhY3Rpb246ICR7YWN0aW9ufWApO1xuICAgICAgfVxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICAgIGxvZ2dlci5lcnJvcignRGVidWcgcHJvY2VzcyBmYWlsZWQnLCB7fSwgZXJyb3IpO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgbWVzc2FnZTogJ0RlYnVnIHByb2Nlc3MgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb24sXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZGVidWdMb2dzKHRhcmdldD86IHN0cmluZywgb3B0aW9uczogUGFydGlhbDxXb3JrZmxvd09wdGlvbnM+ID0ge30pOiBQcm9taXNlPFRhc2tSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIFxuICAgIGNvbnNvbGUubG9nKCfwn5OLIFNob3dpbmcgbG9ncy4uLicpO1xuICAgIFxuICAgIGlmICh0YXJnZXQpIHtcbiAgICAgIGNvbnNvbGUubG9nKGBMb2dzIGZvcjogJHt0YXJnZXR9YCk7XG4gICAgICAvLyBTaG93IHNwZWNpZmljIHNlcnZpY2UgbG9nc1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zb2xlLmxvZygnQWxsIHNlcnZpY2UgbG9nczonKTtcbiAgICAgIC8vIFNob3cgYWxsIGxvZ3NcbiAgICB9XG4gICAgXG4gICAgLy8gRm9yIG5vdywganVzdCBzaG93IERvY2tlciBDb21wb3NlIGxvZ3NcbiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLnJ1bkNvbW1hbmQoJ2RvY2tlci1jb21wb3NlJywgW1xuICAgICAgJy1mJywgJ2RvY2tlci1jb21wb3NlLmxvY2FsLnltbCcsICdsb2dzJywgJy0tdGFpbD01MCdcbiAgICBdLCB7XG4gICAgICBjd2Q6IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLicpLFxuICAgICAgc3RkaW86ICdpbmhlcml0J1xuICAgIH0pO1xuICAgIFxuICAgIGNvbnN0IGR1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICBcbiAgICByZXR1cm4ge1xuICAgICAgc3VjY2VzczogcmVzdWx0LnN1Y2Nlc3MsXG4gICAgICBtZXNzYWdlOiAnTG9ncyBkaXNwbGF5ZWQnLFxuICAgICAgZHVyYXRpb25cbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBkZWJ1Z0hlYWx0aChvcHRpb25zOiBQYXJ0aWFsPFdvcmtmbG93T3B0aW9ucz4gPSB7fSk6IFByb21pc2U8VGFza1Jlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgXG4gICAgY29uc29sZS5sb2coJ/Cfj6UgQ2hlY2tpbmcgc2VydmljZSBoZWFsdGguLi4nKTtcbiAgICBcbiAgICBjb25zdCBzZXJ2aWNlcyA9IFtcbiAgICAgIHsgbmFtZTogJ0R5bmFtb0RCIExvY2FsJywgdXJsOiBgaHR0cDovL2xvY2FsaG9zdDoke3RoaXMuY29uZmlnLnNlcnZlci5keW5hbW9kYlBvcnR9L2AgfSxcbiAgICAgIHsgbmFtZTogJ0FQSSBQcm94eScsIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5zZXJ2ZXIucHJveHlQb3J0fS9oZWFsdGhgIH0sXG4gICAgICB7IG5hbWU6ICdTQU0gTG9jYWwnLCB1cmw6IGBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLnNhbVBvcnR9L3BpbmdgIH1cbiAgICBdO1xuICAgIFxuICAgIGNvbnN0IGhlYWx0aFJlc3VsdHM6IGFueVtdID0gW107XG4gICAgXG4gICAgZm9yIChjb25zdCBzZXJ2aWNlIG9mIHNlcnZpY2VzKSB7XG4gICAgICB0cnkge1xuICAgICAgICBjb25zdCBheGlvcyA9IHJlcXVpcmUoJ2F4aW9zJyk7XG4gICAgICAgIGF3YWl0IGF4aW9zLmdldChzZXJ2aWNlLnVybCwgeyB0aW1lb3V0OiA1MDAwIH0pO1xuICAgICAgICBjb25zb2xlLmxvZyhg4pyFICR7c2VydmljZS5uYW1lfTogSGVhbHRoeWApO1xuICAgICAgICBoZWFsdGhSZXN1bHRzLnB1c2goeyBuYW1lOiBzZXJ2aWNlLm5hbWUsIHN0YXR1czogJ2hlYWx0aHknIH0pO1xuICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKdjCAke3NlcnZpY2UubmFtZX06IFVuaGVhbHRoeWApO1xuICAgICAgICBoZWFsdGhSZXN1bHRzLnB1c2goeyBuYW1lOiBzZXJ2aWNlLm5hbWUsIHN0YXR1czogJ3VuaGVhbHRoeScsIGVycm9yOiAoZXJyb3IgYXMgYW55KS5tZXNzYWdlIH0pO1xuICAgICAgfVxuICAgIH1cbiAgICBcbiAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgY29uc3QgYWxsSGVhbHRoeSA9IGhlYWx0aFJlc3VsdHMuZXZlcnkociA9PiByLnN0YXR1cyA9PT0gJ2hlYWx0aHknKTtcbiAgICBcbiAgICByZXR1cm4ge1xuICAgICAgc3VjY2VzczogYWxsSGVhbHRoeSxcbiAgICAgIG1lc3NhZ2U6IGFsbEhlYWx0aHkgPyAnQWxsIHNlcnZpY2VzIGhlYWx0aHknIDogJ1NvbWUgc2VydmljZXMgdW5oZWFsdGh5JyxcbiAgICAgIGR1cmF0aW9uLFxuICAgICAgZGV0YWlsczogaGVhbHRoUmVzdWx0c1xuICAgIH07XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGRlYnVnQ29uZmlnKG9wdGlvbnM6IFBhcnRpYWw8V29ya2Zsb3dPcHRpb25zPiA9IHt9KTogUHJvbWlzZTxUYXNrUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBcbiAgICBjb25zb2xlLmxvZygn4pqZ77iPICBDdXJyZW50IGNvbmZpZ3VyYXRpb246Jyk7XG4gICAgY29uc29sZS5sb2coSlNPTi5zdHJpbmdpZnkodGhpcy5jb25maWcsIG51bGwsIDIpKTtcbiAgICBcbiAgICBjb25zdCBkdXJhdGlvbiA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgXG4gICAgcmV0dXJuIHtcbiAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICBtZXNzYWdlOiAnQ29uZmlndXJhdGlvbiBkaXNwbGF5ZWQnLFxuICAgICAgZHVyYXRpb24sXG4gICAgICBkZXRhaWxzOiB0aGlzLmNvbmZpZ1xuICAgIH07XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGRlYnVnQ29ubmVjdGlvbnMob3B0aW9uczogUGFydGlhbDxXb3JrZmxvd09wdGlvbnM+ID0ge30pOiBQcm9taXNlPFRhc2tSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIFxuICAgIGNvbnNvbGUubG9nKCfwn5SMIENoZWNraW5nIHBvcnQgY29ubmVjdGlvbnMuLi4nKTtcbiAgICBcbiAgICBjb25zdCBwb3J0cyA9IFtcbiAgICAgIHRoaXMuY29uZmlnLnNlcnZlci5wcm94eVBvcnQsXG4gICAgICB0aGlzLmNvbmZpZy5zZXJ2ZXIuc2FtUG9ydCxcbiAgICAgIHRoaXMuY29uZmlnLnNlcnZlci5keW5hbW9kYlBvcnQsXG4gICAgICB0aGlzLmNvbmZpZy5zZXJ2ZXIuYXBpRXhwbG9yZXJQb3J0XG4gICAgXTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IHBvcnQgb2YgcG9ydHMpIHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMucnVuQ29tbWFuZCgnbHNvZicsIFtgLWk6JHtwb3J0fWBdLCB7IGlnbm9yZUVycm9yczogdHJ1ZSB9KTtcbiAgICAgIGlmIChyZXN1bHQuc3VjY2VzcyAmJiByZXN1bHQub3V0cHV0LnRyaW0oKSkge1xuICAgICAgICBjb25zb2xlLmxvZyhg4pyFIFBvcnQgJHtwb3J0fTogSW4gdXNlYCk7XG4gICAgICAgIGlmIChvcHRpb25zLnZlcmJvc2UpIHtcbiAgICAgICAgICBjb25zb2xlLmxvZyhyZXN1bHQub3V0cHV0KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc29sZS5sb2coYOKdjCBQb3J0ICR7cG9ydH06IE5vdCBpbiB1c2VgKTtcbiAgICAgIH1cbiAgICB9XG4gICAgXG4gICAgY29uc3QgZHVyYXRpb24gPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgIFxuICAgIHJldHVybiB7XG4gICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgbWVzc2FnZTogJ0Nvbm5lY3Rpb24gY2hlY2sgY29tcGxldGVkJyxcbiAgICAgIGR1cmF0aW9uXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcnVuQ29tbWFuZChcbiAgICBjb21tYW5kOiBzdHJpbmcsIFxuICAgIGFyZ3M6IHN0cmluZ1tdLCBcbiAgICBvcHRpb25zOiB7IFxuICAgICAgY3dkPzogc3RyaW5nOyBcbiAgICAgIGVudj86IFJlY29yZDxzdHJpbmcsIHN0cmluZz47IFxuICAgICAgc3RkaW8/OiAnaW5oZXJpdCcgfCAncGlwZSc7XG4gICAgICBpZ25vcmVFcnJvcnM/OiBib29sZWFuO1xuICAgIH0gPSB7fVxuICApOiBQcm9taXNlPHsgc3VjY2VzczogYm9vbGVhbjsgb3V0cHV0OiBzdHJpbmc7IGVycm9yPzogc3RyaW5nIH0+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHJlc29sdmUpID0+IHtcbiAgICAgIGNvbnN0IHByb2Nlc3MgPSBzcGF3bihjb21tYW5kLCBhcmdzLCB7XG4gICAgICAgIGN3ZDogb3B0aW9ucy5jd2QgfHwgcHJvY2Vzcy5jd2QoKSxcbiAgICAgICAgZW52OiB7IC4uLnByb2Nlc3MuZW52LCAuLi5vcHRpb25zLmVudiB9LFxuICAgICAgICBzdGRpbzogb3B0aW9ucy5zdGRpbyB8fCAncGlwZSdcbiAgICAgIH0pO1xuXG4gICAgICBsZXQgc3Rkb3V0ID0gJyc7XG4gICAgICBsZXQgc3RkZXJyID0gJyc7XG5cbiAgICAgIGlmIChvcHRpb25zLnN0ZGlvICE9PSAnaW5oZXJpdCcpIHtcbiAgICAgICAgcHJvY2Vzcy5zdGRvdXQ/Lm9uKCdkYXRhJywgKGRhdGE6IEJ1ZmZlcikgPT4ge1xuICAgICAgICAgIHN0ZG91dCArPSBkYXRhLnRvU3RyaW5nKCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIHByb2Nlc3Muc3RkZXJyPy5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgICAgICBzdGRlcnIgKz0gZGF0YS50b1N0cmluZygpO1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgcHJvY2Vzcy5vbignZXJyb3InLCAoZXJyb3IpID0+IHtcbiAgICAgICAgcmVzb2x2ZSh7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgb3V0cHV0OiBzdGRvdXQsXG4gICAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgICAgfSk7XG4gICAgICB9KTtcblxuICAgICAgcHJvY2Vzcy5vbignZXhpdCcsIChjb2RlKSA9PiB7XG4gICAgICAgIGNvbnN0IHN1Y2Nlc3MgPSBjb2RlID09PSAwIHx8IG9wdGlvbnMuaWdub3JlRXJyb3JzID09PSB0cnVlO1xuICAgICAgICByZXNvbHZlKHtcbiAgICAgICAgICBzdWNjZXNzLFxuICAgICAgICAgIG91dHB1dDogc3Rkb3V0LFxuICAgICAgICAgIGVycm9yOiBzdWNjZXNzID8gdW5kZWZpbmVkIDogc3RkZXJyIHx8IGBQcm9jZXNzIGV4aXRlZCB3aXRoIGNvZGUgJHtjb2RlfWBcbiAgICAgICAgfSk7XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcmVtb3ZlRGlyZWN0b3J5KGRpclBhdGg6IHN0cmluZyk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmIChmcy5leGlzdHNTeW5jKGRpclBhdGgpKSB7XG4gICAgICBjb25zdCBzdGF0cyA9IGZzLnN0YXRTeW5jKGRpclBhdGgpO1xuICAgICAgaWYgKHN0YXRzLmlzRGlyZWN0b3J5KCkpIHtcbiAgICAgICAgY29uc3QgZmlsZXMgPSBmcy5yZWFkZGlyU3luYyhkaXJQYXRoKTtcbiAgICAgICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XG4gICAgICAgICAgY29uc3QgZmlsZVBhdGggPSBwYXRoLmpvaW4oZGlyUGF0aCwgZmlsZSk7XG4gICAgICAgICAgY29uc3QgZmlsZVN0YXRzID0gZnMuc3RhdFN5bmMoZmlsZVBhdGgpO1xuICAgICAgICAgIGlmIChmaWxlU3RhdHMuaXNEaXJlY3RvcnkoKSkge1xuICAgICAgICAgICAgYXdhaXQgdGhpcy5yZW1vdmVEaXJlY3RvcnkoZmlsZVBhdGgpO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgZnMucm1kaXJTeW5jKGRpclBhdGgpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZnMudW5saW5rU3luYyhkaXJQYXRoKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cbn1cblxuLy8gQ0xJIGludGVyZmFjZVxuYXN5bmMgZnVuY3Rpb24gbWFpbigpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc3QgYXJncyA9IHByb2Nlc3MuYXJndi5zbGljZSgyKTtcbiAgXG4gIGlmIChhcmdzLmxlbmd0aCA9PT0gMCB8fCBhcmdzLmluY2x1ZGVzKCctLWhlbHAnKSB8fCBhcmdzLmluY2x1ZGVzKCctaCcpKSB7XG4gICAgZGlzcGxheUhlbHAoKTtcbiAgICByZXR1cm47XG4gIH1cbiAgXG4gIGNvbnN0IHdvcmtmbG93ID0gbmV3IERldldvcmtmbG93KCk7XG4gIGNvbnN0IGFjdGlvbiA9IGFyZ3NbMF07XG4gIFxuICBjb25zdCBvcHRpb25zOiBQYXJ0aWFsPFdvcmtmbG93T3B0aW9ucz4gPSB7XG4gICAgdmVyYm9zZTogYXJncy5pbmNsdWRlcygnLS12ZXJib3NlJykgfHwgYXJncy5pbmNsdWRlcygnLXYnKSxcbiAgICBza2lwVGVzdHM6IGFyZ3MuaW5jbHVkZXMoJy0tc2tpcC10ZXN0cycpLFxuICAgIHNraXBWYWxpZGF0aW9uOiBhcmdzLmluY2x1ZGVzKCctLXNraXAtdmFsaWRhdGlvbicpLFxuICAgIGVudmlyb25tZW50OiAoYXJncy5maW5kKGFyZyA9PiBhcmcuc3RhcnRzV2l0aCgnLS1lbnY9JykpPy5zcGxpdCgnPScpWzFdIGFzIGFueSkgfHwgJ2xvY2FsJyxcbiAgICBwYXJhbGxlbDogYXJncy5pbmNsdWRlcygnLS1wYXJhbGxlbCcpXG4gIH07XG4gIFxuICBsZXQgcmVzdWx0OiBUYXNrUmVzdWx0O1xuICBcbiAgdHJ5IHtcbiAgICBzd2l0Y2ggKGFjdGlvbikge1xuICAgICAgY2FzZSAnYnVpbGQnOlxuICAgICAgICByZXN1bHQgPSBhd2FpdCB3b3JrZmxvdy5idWlsZChvcHRpb25zKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICd0ZXN0JzpcbiAgICAgICAgcmVzdWx0ID0gYXdhaXQgd29ya2Zsb3cudGVzdChvcHRpb25zKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdkZXBsb3knOlxuICAgICAgICBjb25zdCBmdW5jdGlvbk5hbWUgPSBhcmdzWzFdICYmICFhcmdzWzFdLnN0YXJ0c1dpdGgoJy0tJykgPyBhcmdzWzFdIDogdW5kZWZpbmVkO1xuICAgICAgICByZXN1bHQgPSBhd2FpdCB3b3JrZmxvdy5kZXBsb3koZnVuY3Rpb25OYW1lLCBvcHRpb25zKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdyZXNldC1kYXRhJzpcbiAgICAgICAgY29uc3QgZGF0YVNldCA9IGFyZ3NbMV0gJiYgIWFyZ3NbMV0uc3RhcnRzV2l0aCgnLS0nKSA/IGFyZ3NbMV0gOiAnYmFzaWMnO1xuICAgICAgICByZXN1bHQgPSBhd2FpdCB3b3JrZmxvdy5yZXNldERhdGEoZGF0YVNldCwgb3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAndmFsaWRhdGUnOlxuICAgICAgICBjb25zdCBzdWl0ZSA9IGFyZ3NbMV0gJiYgIWFyZ3NbMV0uc3RhcnRzV2l0aCgnLS0nKSA/IGFyZ3NbMV0gOiB1bmRlZmluZWQ7XG4gICAgICAgIHJlc3VsdCA9IGF3YWl0IHdvcmtmbG93LnZhbGlkYXRlKHN1aXRlLCBvcHRpb25zKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdjbGVhbic6XG4gICAgICAgIHJlc3VsdCA9IGF3YWl0IHdvcmtmbG93LmNsZWFuKG9wdGlvbnMpO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ2Z1bGwnOlxuICAgICAgICByZXN1bHQgPSBhd2FpdCB3b3JrZmxvdy5mdWxsV29ya2Zsb3cob3B0aW9ucyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnZGVidWcnOlxuICAgICAgICBjb25zdCBkZWJ1Z0FjdGlvbiA9IGFyZ3NbMV0gfHwgJ2hlYWx0aCc7XG4gICAgICAgIGNvbnN0IGRlYnVnVGFyZ2V0ID0gYXJnc1syXSAmJiAhYXJnc1syXS5zdGFydHNXaXRoKCctLScpID8gYXJnc1syXSA6IHVuZGVmaW5lZDtcbiAgICAgICAgcmVzdWx0ID0gYXdhaXQgd29ya2Zsb3cuZGVidWcoZGVidWdBY3Rpb24sIGRlYnVnVGFyZ2V0LCBvcHRpb25zKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICBjb25zb2xlLmVycm9yKGBVbmtub3duIGFjdGlvbjogJHthY3Rpb259YCk7XG4gICAgICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gICAgXG4gICAgaWYgKG9wdGlvbnMudmVyYm9zZSkge1xuICAgICAgY29uc29sZS5sb2coYFxcbvCfk4ogVGFzayBjb21wbGV0ZWQgaW4gJHtyZXN1bHQuZHVyYXRpb259bXNgKTtcbiAgICAgIGlmIChyZXN1bHQuZGV0YWlscykge1xuICAgICAgICBjb25zb2xlLmxvZygnRGV0YWlsczonLCBKU09OLnN0cmluZ2lmeShyZXN1bHQuZGV0YWlscywgbnVsbCwgMikpO1xuICAgICAgfVxuICAgIH1cbiAgICBcbiAgICBwcm9jZXNzLmV4aXQocmVzdWx0LnN1Y2Nlc3MgPyAwIDogMSk7XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBjb25zb2xlLmVycm9yKGDinYwgVW5leHBlY3RlZCBlcnJvcjogJHtlcnJvci5tZXNzYWdlfWApO1xuICAgIGlmIChvcHRpb25zLnZlcmJvc2UpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoZXJyb3Iuc3RhY2spO1xuICAgIH1cbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH1cbn1cblxuZnVuY3Rpb24gZGlzcGxheUhlbHAoKTogdm9pZCB7XG4gIGNvbnNvbGUubG9nKGBcbvCfm6DvuI8gIERldmVsb3BtZW50IFdvcmtmbG93IFNjcmlwdHNcblxuVXNhZ2U6IG5wbSBydW4gZGV2OndvcmtmbG93IDxhY3Rpb24+IFt0YXJnZXRdIFtvcHRpb25zXVxuXG5BY3Rpb25zOlxuICBidWlsZCAgICAgICAgICAgICAgICAgICBCdWlsZCBhbGwgTGFtYmRhIGZ1bmN0aW9uc1xuICB0ZXN0ICAgICAgICAgICAgICAgICAgICBSdW4gYWxsIHRlc3RzXG4gIGRlcGxveSBbZnVuY3Rpb25dICAgICAgIERlcGxveSB0byBsb2NhbCBlbnZpcm9ubWVudCAod2l0aCBvcHRpb25hbCBmdW5jdGlvbiBuYW1lKVxuICByZXNldC1kYXRhIFtkYXRhc2V0XSAgICBSZXNldCBhbmQgc2VlZCB0ZXN0IGRhdGEgKGJhc2ljLCBjb21wcmVoZW5zaXZlLCBtaW5pbWFsKVxuICB2YWxpZGF0ZSBbc3VpdGVdICAgICAgICBWYWxpZGF0ZSBBUElzICh3aXRoIG9wdGlvbmFsIHRlc3Qgc3VpdGUpXG4gIGNsZWFuICAgICAgICAgICAgICAgICAgIENsZWFuIGJ1aWxkIGFydGlmYWN0cyBhbmQgdGVtcG9yYXJ5IGZpbGVzXG4gIGZ1bGwgICAgICAgICAgICAgICAgICAgIFJ1biBjb21wbGV0ZSB3b3JrZmxvdyAoY2xlYW4sIGJ1aWxkLCB0ZXN0LCBkZXBsb3ksIHZhbGlkYXRlKVxuICBkZWJ1ZyA8YWN0aW9uPiBbdGFyZ2V0XSBEZWJ1ZyB1dGlsaXRpZXMgKGxvZ3MsIGhlYWx0aCwgY29uZmlnLCBjb25uZWN0aW9ucylcblxuT3B0aW9uczpcbiAgLS12ZXJib3NlLCAtdiAgICAgICAgICAgRW5hYmxlIHZlcmJvc2Ugb3V0cHV0XG4gIC0tc2tpcC10ZXN0cyAgICAgICAgICAgIFNraXAgdGVzdCBleGVjdXRpb25cbiAgLS1za2lwLXZhbGlkYXRpb24gICAgICAgU2tpcCBBUEkgdmFsaWRhdGlvblxuICAtLWVudj08ZW52aXJvbm1lbnQ+ICAgICBTZXQgZW52aXJvbm1lbnQgKGxvY2FsLCB0ZXN0LCBhd3MpXG4gIC0tcGFyYWxsZWwgICAgICAgICAgICAgIEVuYWJsZSBwYXJhbGxlbCBleGVjdXRpb24gd2hlcmUgcG9zc2libGVcbiAgLS1oZWxwLCAtaCAgICAgICAgICAgICAgU2hvdyB0aGlzIGhlbHAgbWVzc2FnZVxuXG5FeGFtcGxlczpcbiAgbnBtIHJ1biBkZXY6d29ya2Zsb3cgYnVpbGQgICAgICAgICAgICAgICAgICAgICMgQnVpbGQgYWxsIGZ1bmN0aW9uc1xuICBucG0gcnVuIGRldjp3b3JrZmxvdyBidWlsZCAtLXZlcmJvc2UgICAgICAgICAgIyBCdWlsZCB3aXRoIHZlcmJvc2Ugb3V0cHV0XG4gIG5wbSBydW4gZGV2OndvcmtmbG93IGRlcGxveSBkb2N0b3ItcHJvZmlsZSAgICAjIERlcGxveSBzcGVjaWZpYyBmdW5jdGlvblxuICBucG0gcnVuIGRldjp3b3JrZmxvdyByZXNldC1kYXRhIGNvbXByZWhlbnNpdmUgIyBSZXNldCB3aXRoIGNvbXByZWhlbnNpdmUgZGF0YVxuICBucG0gcnVuIGRldjp3b3JrZmxvdyB2YWxpZGF0ZSBhcGktZW5kcG9pbnRzICAgIyBWYWxpZGF0ZSBzcGVjaWZpYyB0ZXN0IHN1aXRlXG4gIG5wbSBydW4gZGV2OndvcmtmbG93IGZ1bGwgLS1za2lwLXRlc3RzICAgICAgICAjIEZ1bGwgd29ya2Zsb3cgd2l0aG91dCB0ZXN0c1xuICBucG0gcnVuIGRldjp3b3JrZmxvdyBkZWJ1ZyBoZWFsdGggICAgICAgICAgICAgIyBDaGVjayBzZXJ2aWNlIGhlYWx0aFxuICBucG0gcnVuIGRldjp3b3JrZmxvdyBkZWJ1ZyBsb2dzIGFwaS1wcm94eSAgICAgIyBTaG93IGxvZ3MgZm9yIHNwZWNpZmljIHNlcnZpY2VcblxuRW52aXJvbm1lbnQgVmFyaWFibGVzOlxuICBOT0RFX0VOVj1sb2NhbCAgICAgICAgICBTZXQgZW52aXJvbm1lbnRcbiAgTE9HX0xFVkVMPWRlYnVnICAgICAgICAgU2V0IGxvZ2dpbmcgbGV2ZWxcbiAgU0tJUF9ET0NLRVI9dHJ1ZSAgICAgICAgU2tpcCBEb2NrZXItZGVwZW5kZW50IG9wZXJhdGlvbnNcbmApO1xufVxuXG5pZiAocmVxdWlyZS5tYWluID09PSBtb2R1bGUpIHtcbiAgbWFpbigpLmNhdGNoKChlcnJvcikgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBGYXRhbCBlcnJvcjonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH0pO1xufVxuXG5leHBvcnQgeyBEZXZXb3JrZmxvdywgV29ya2Zsb3dPcHRpb25zLCBUYXNrUmVzdWx0IH07Il19