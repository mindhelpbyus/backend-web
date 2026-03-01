"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BuildManager = void 0;
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path_1 = __importDefault(require("path"));
const events_1 = require("events");
const build_validator_1 = require("./build-validator");
const build_reporter_1 = require("./build-reporter");
class BuildManager extends events_1.EventEmitter {
    constructor(config) {
        super();
        this.lambdaFunctions = new Map();
        this.buildQueue = [];
        this.activeBuildProcesses = new Map();
        this.buildCache = new Map();
        this.config = config;
        // Initialize validator if enabled
        if (config.enableValidation) {
            const validationConfig = {
                rootDir: config.rootDir,
                enablePerformanceChecks: true,
                enableSizeChecks: true,
                enableDependencyChecks: true,
                maxBuildTime: 30000, // 30 seconds
                maxBundleSize: 10 * 1024 * 1024, // 10MB
                ...config.validationConfig
            };
            this.validator = new build_validator_1.BuildValidator(validationConfig);
        }
        // Initialize reporter if enabled
        if (config.enableReporting) {
            const reportConfig = {
                outputDir: path_1.default.join(config.rootDir, 'build-reports'),
                enableHtmlReports: true,
                enableJsonReports: true,
                enableConsoleReports: true,
                retainReports: 10,
                ...config.reportConfig
            };
            this.reporter = new build_reporter_1.BuildReporter(reportConfig);
        }
    }
    async initialize() {
        console.log('Initializing build manager...');
        await this.discoverLambdaFunctions();
        console.log(`Discovered ${this.lambdaFunctions.size} Lambda functions`);
    }
    async discoverLambdaFunctions() {
        const lambdasDir = path_1.default.join(this.config.rootDir, 'src/lambdas');
        try {
            const entries = await fs_1.promises.readdir(lambdasDir, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    const functionPath = path_1.default.join(lambdasDir, entry.name);
                    const packageJsonPath = path_1.default.join(functionPath, 'package.json');
                    let hasPackageJson = false;
                    let lastModified = new Date();
                    try {
                        const stats = await fs_1.promises.stat(packageJsonPath);
                        hasPackageJson = true;
                        lastModified = stats.mtime;
                    }
                    catch (_a) {
                        // No package.json, check for source files
                        try {
                            const srcPath = path_1.default.join(functionPath, 'src');
                            const srcStats = await fs_1.promises.stat(srcPath);
                            lastModified = srcStats.mtime;
                        }
                        catch (_b) {
                            continue; // Skip if no src directory
                        }
                    }
                    this.lambdaFunctions.set(entry.name, {
                        name: entry.name,
                        path: functionPath,
                        packageJsonPath,
                        hasPackageJson,
                        lastModified
                    });
                }
            }
        }
        catch (error) {
            console.error('Error discovering Lambda functions:', error);
            throw error;
        }
    }
    async buildAll() {
        console.log('Building all Lambda functions...');
        const functionNames = Array.from(this.lambdaFunctions.keys());
        let results;
        if (this.config.parallelBuilds) {
            results = await this.buildParallel(functionNames);
        }
        else {
            results = await this.buildSequential(functionNames);
        }
        // Generate report if enabled
        if (this.reporter) {
            const validations = await this.validateResults(results);
            await this.reporter.generateReport(results, validations);
        }
        return results;
    }
    async buildFunction(functionName) {
        const lambdaFunction = this.lambdaFunctions.get(functionName);
        if (!lambdaFunction) {
            throw new Error(`Lambda function '${functionName}' not found`);
        }
        console.log(`Building ${functionName}...`);
        const startTime = Date.now();
        try {
            const result = await this.executeBuild(lambdaFunction);
            const buildTime = Date.now() - startTime;
            const buildResult = {
                success: result.success,
                functionName,
                buildTime,
                errors: result.errors,
                warnings: result.warnings,
                outputPath: result.outputPath,
                timestamp: new Date()
            };
            // Update cache and last built time
            this.buildCache.set(functionName, buildResult);
            if (result.success) {
                lambdaFunction.lastBuilt = new Date();
            }
            // Validate build if enabled
            if (this.validator && result.success) {
                try {
                    const validation = await this.validator.validateBuild(buildResult);
                    this.emit('buildValidated', validation);
                }
                catch (validationError) {
                    console.warn(`Validation failed for ${functionName}:`, validationError);
                }
            }
            this.emit('buildComplete', buildResult);
            return buildResult;
        }
        catch (error) {
            const buildTime = Date.now() - startTime;
            const buildResult = {
                success: false,
                functionName,
                buildTime,
                errors: [error instanceof Error ? error.message : String(error)],
                warnings: [],
                timestamp: new Date()
            };
            this.emit('buildComplete', buildResult);
            return buildResult;
        }
    }
    async buildParallel(functionNames) {
        const results = [];
        const batches = this.createBatches(functionNames, this.config.maxParallelBuilds);
        for (const batch of batches) {
            const batchPromises = batch.map(name => this.buildFunction(name));
            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);
        }
        return results;
    }
    async buildSequential(functionNames) {
        const results = [];
        for (const functionName of functionNames) {
            const result = await this.buildFunction(functionName);
            results.push(result);
        }
        return results;
    }
    createBatches(items, batchSize) {
        const batches = [];
        for (let i = 0; i < items.length; i += batchSize) {
            batches.push(items.slice(i, i + batchSize));
        }
        return batches;
    }
    async executeBuild(lambdaFunction) {
        return new Promise((resolve) => {
            var _a, _b;
            const errors = [];
            const warnings = [];
            // Set up environment with root node_modules in PATH
            const env = {
                ...process.env,
                PATH: `${path_1.default.join(this.config.rootDir, 'node_modules/.bin')}:${process.env.PATH}`
            };
            const buildProcess = (0, child_process_1.spawn)('npm', ['run', 'build'], {
                cwd: lambdaFunction.path,
                env,
                stdio: ['pipe', 'pipe', 'pipe']
            });
            this.activeBuildProcesses.set(lambdaFunction.name, buildProcess);
            let stdout = '';
            let stderr = '';
            (_a = buildProcess.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
                stdout += data.toString();
            });
            (_b = buildProcess.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
                stderr += data.toString();
            });
            buildProcess.on('close', (code) => {
                this.activeBuildProcesses.delete(lambdaFunction.name);
                if (code === 0) {
                    const outputPath = path_1.default.join(lambdaFunction.path, 'dist');
                    resolve({
                        success: true,
                        errors: [],
                        warnings: this.parseWarnings(stdout),
                        outputPath
                    });
                }
                else {
                    errors.push(`Build failed with exit code ${code}`);
                    if (stderr) {
                        errors.push(...this.parseErrors(stderr));
                    }
                    if (stdout) {
                        errors.push(...this.parseErrors(stdout));
                    }
                    resolve({
                        success: false,
                        errors,
                        warnings: this.parseWarnings(stdout)
                    });
                }
            });
            buildProcess.on('error', (error) => {
                this.activeBuildProcesses.delete(lambdaFunction.name);
                resolve({
                    success: false,
                    errors: [`Process error: ${error.message}`],
                    warnings: []
                });
            });
        });
    }
    parseErrors(output) {
        const errors = [];
        const lines = output.split('\n');
        for (const line of lines) {
            if (line.includes('error') || line.includes('Error') || line.includes('ERROR')) {
                errors.push(line.trim());
            }
        }
        return errors;
    }
    parseWarnings(output) {
        const warnings = [];
        const lines = output.split('\n');
        for (const line of lines) {
            if (line.includes('warning') || line.includes('Warning') || line.includes('WARN')) {
                warnings.push(line.trim());
            }
        }
        return warnings;
    }
    async needsRebuild(functionName) {
        const lambdaFunction = this.lambdaFunctions.get(functionName);
        if (!lambdaFunction || !lambdaFunction.lastBuilt) {
            return true;
        }
        try {
            const srcPath = path_1.default.join(lambdaFunction.path, 'src');
            const srcStats = await fs_1.promises.stat(srcPath);
            return srcStats.mtime > lambdaFunction.lastBuilt;
        }
        catch (_a) {
            return true;
        }
    }
    async buildModified() {
        const modifiedFunctions = [];
        for (const [name, lambdaFunction] of this.lambdaFunctions) {
            if (await this.needsRebuild(name)) {
                modifiedFunctions.push(name);
            }
        }
        if (modifiedFunctions.length === 0) {
            console.log('No functions need rebuilding');
            return [];
        }
        console.log(`Building ${modifiedFunctions.length} modified functions: ${modifiedFunctions.join(', ')}`);
        if (this.config.parallelBuilds) {
            return this.buildParallel(modifiedFunctions);
        }
        else {
            return this.buildSequential(modifiedFunctions);
        }
    }
    getBuildHistory() {
        return Array.from(this.buildCache.values()).sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    }
    getActiveBuildProcesses() {
        return Array.from(this.activeBuildProcesses.keys());
    }
    async cancelBuild(functionName) {
        const process = this.activeBuildProcesses.get(functionName);
        if (process) {
            process.kill('SIGTERM');
            return true;
        }
        return false;
    }
    async cancelAllBuilds() {
        const processes = Array.from(this.activeBuildProcesses.values());
        processes.forEach(process => process.kill('SIGTERM'));
        this.activeBuildProcesses.clear();
    }
    getLambdaFunctions() {
        return Array.from(this.lambdaFunctions.values());
    }
    async validateResults(results) {
        if (!this.validator) {
            return [];
        }
        const validations = [];
        for (const result of results) {
            if (result.success) {
                try {
                    const validation = await this.validator.validateBuild(result);
                    validations.push(validation);
                }
                catch (error) {
                    console.warn(`Validation failed for ${result.functionName}:`, error);
                }
            }
        }
        return validations;
    }
}
exports.BuildManager = BuildManager;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYnVpbGQtbWFuYWdlci5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImJ1aWxkLW1hbmFnZXIudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7O0FBQUEsaURBQW9EO0FBQ3BELDJCQUFvQztBQUNwQyxnREFBd0I7QUFDeEIsbUNBQXNDO0FBQ3RDLHVEQUE0RjtBQUM1RixxREFBK0Q7QUFrQy9ELE1BQWEsWUFBYSxTQUFRLHFCQUFZO0lBUzVDLFlBQVksTUFBbUI7UUFDN0IsS0FBSyxFQUFFLENBQUM7UUFSRixvQkFBZSxHQUFnQyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQ3pELGVBQVUsR0FBYSxFQUFFLENBQUM7UUFDMUIseUJBQW9CLEdBQThCLElBQUksR0FBRyxFQUFFLENBQUM7UUFDNUQsZUFBVSxHQUE2QixJQUFJLEdBQUcsRUFBRSxDQUFDO1FBTXZELElBQUksQ0FBQyxNQUFNLEdBQUcsTUFBTSxDQUFDO1FBRXJCLGtDQUFrQztRQUNsQyxJQUFJLE1BQU0sQ0FBQyxnQkFBZ0IsRUFBRSxDQUFDO1lBQzVCLE1BQU0sZ0JBQWdCLEdBQTBCO2dCQUM5QyxPQUFPLEVBQUUsTUFBTSxDQUFDLE9BQU87Z0JBQ3ZCLHVCQUF1QixFQUFFLElBQUk7Z0JBQzdCLGdCQUFnQixFQUFFLElBQUk7Z0JBQ3RCLHNCQUFzQixFQUFFLElBQUk7Z0JBQzVCLFlBQVksRUFBRSxLQUFLLEVBQUUsYUFBYTtnQkFDbEMsYUFBYSxFQUFFLEVBQUUsR0FBRyxJQUFJLEdBQUcsSUFBSSxFQUFFLE9BQU87Z0JBQ3hDLEdBQUcsTUFBTSxDQUFDLGdCQUFnQjthQUMzQixDQUFDO1lBQ0YsSUFBSSxDQUFDLFNBQVMsR0FBRyxJQUFJLGdDQUFjLENBQUMsZ0JBQWdCLENBQUMsQ0FBQztRQUN4RCxDQUFDO1FBRUQsaUNBQWlDO1FBQ2pDLElBQUksTUFBTSxDQUFDLGVBQWUsRUFBRSxDQUFDO1lBQzNCLE1BQU0sWUFBWSxHQUFpQjtnQkFDakMsU0FBUyxFQUFFLGNBQUksQ0FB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TSxDQUFDLENBQUM7b0JBQzlELFdBQVcsQ0FBQyxJQUFJLENBQUMsVUFBVSxDQUFDLENBQUM7Z0JBQy9CLENBQUM7Z0JBQUMsT0FBTyxLQUFLLEVBQUUsQ0FBQztvQkFDZixPQUFPLENBQUMsSUFBSSxDQUFDLHlCQUF5QixNQUFNLENBQUMsWUFBWSxHQUFHLEVBQUUsS0FBSyxDQUFDLENBQUM7Z0JBQ3ZFLENBQUM7WUFDSCxDQUFDO1FBQ0gsQ0FBQztRQUVELE9BQU8sV0FBVyxDQUFDO0lBQ3JCLENBQUM7Q0FDRjtBQXBZRCxvQ0FvWUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBzcGF3biwgQ2hpbGRQcm9jZXNzIH0gZnJvbSAnY2hpbGRfcHJvY2Vzcyc7XG5pbXBvcnQgeyBwcm9taXNlcyBhcyBmcyB9IGZyb20gJ2ZzJztcbmltcG9ydCBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcbmltcG9ydCB7IEJ1aWxkVmFsaWRhdG9yLCBCdWlsZFZhbGlkYXRpb25Db25maWcsIFZhbGlkYXRpb25SZXN1bHQgfSBmcm9tICcuL2J1aWxkLXZhbGlkYXRvcic7XG5pbXBvcnQgeyBCdWlsZFJlcG9ydGVyLCBSZXBvcnRDb25maWcgfSBmcm9tICcuL2J1aWxkLXJlcG9ydGVyJztcblxuZXhwb3J0IGludGVyZmFjZSBCdWlsZENvbmZpZyB7XG4gIHJvb3REaXI6IHN0cmluZztcbiAgbGFtYmRhRGlyczogc3RyaW5nW107XG4gIG91dHB1dERpcjogc3RyaW5nO1xuICB3YXRjaE1vZGU6IGJvb2xlYW47XG4gIHBhcmFsbGVsQnVpbGRzOiBib29sZWFuO1xuICBtYXhQYXJhbGxlbEJ1aWxkczogbnVtYmVyO1xuICBlbmFibGVWYWxpZGF0aW9uOiBib29sZWFuO1xuICBlbmFibGVSZXBvcnRpbmc6IGJvb2xlYW47XG4gIHZhbGlkYXRpb25Db25maWc/OiBQYXJ0aWFsPEJ1aWxkVmFsaWRhdGlvbkNvbmZpZz47XG4gIHJlcG9ydENvbmZpZz86IFBhcnRpYWw8UmVwb3J0Q29uZmlnPjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBCdWlsZFJlc3VsdCB7XG4gIHN1Y2Nlc3M6IGJvb2xlYW47XG4gIGZ1bmN0aW9uTmFtZTogc3RyaW5nO1xuICBidWlsZFRpbWU6IG51bWJlcjtcbiAgZXJyb3JzOiBzdHJpbmdbXTtcbiAgd2FybmluZ3M6IHN0cmluZ1tdO1xuICBvdXRwdXRQYXRoPzogc3RyaW5nO1xuICB0aW1lc3RhbXA6IERhdGU7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgTGFtYmRhRnVuY3Rpb24ge1xuICBuYW1lOiBzdHJpbmc7XG4gIHBhdGg6IHN0cmluZztcbiAgcGFja2FnZUpzb25QYXRoOiBzdHJpbmc7XG4gIGhhc1BhY2thZ2VKc29uOiBib29sZWFuO1xuICBsYXN0TW9kaWZpZWQ6IERhdGU7XG4gIGxhc3RCdWlsdD86IERhdGU7XG59XG5cbmV4cG9ydCBjbGFzcyBCdWlsZE1hbmFnZXIgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGNvbmZpZzogQnVpbGRDb25maWc7XG4gIHByaXZhdGUgbGFtYmRhRnVuY3Rpb25zOiBNYXA8c3RyaW5nLCBMYW1iZGFGdW5jdGlvbj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgYnVpbGRRdWV1ZTogc3RyaW5nW10gPSBbXTtcbiAgcHJpdmF0ZSBhY3RpdmVCdWlsZFByb2Nlc3NlczogTWFwPHN0cmluZywgQ2hpbGRQcm9jZXNzPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBidWlsZENhY2hlOiBNYXA8c3RyaW5nLCBCdWlsZFJlc3VsdD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgdmFsaWRhdG9yPzogQnVpbGRWYWxpZGF0b3I7XG4gIHByaXZhdGUgcmVwb3J0ZXI/OiBCdWlsZFJlcG9ydGVyO1xuXG4gIGNvbnN0cnVjdG9yKGNvbmZpZzogQnVpbGRDb25maWcpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuY29uZmlnID0gY29uZmlnO1xuICAgIFxuICAgIC8vIEluaXRpYWxpemUgdmFsaWRhdG9yIGlmIGVuYWJsZWRcbiAgICBpZiAoY29uZmlnLmVuYWJsZVZhbGlkYXRpb24pIHtcbiAgICAgIGNvbnN0IHZhbGlkYXRpb25Db25maWc6IEJ1aWxkVmFsaWRhdGlvbkNvbmZpZyA9IHtcbiAgICAgICAgcm9vdERpcjogY29uZmlnLnJvb3REaXIsXG4gICAgICAgIGVuYWJsZVBlcmZvcm1hbmNlQ2hlY2tzOiB0cnVlLFxuICAgICAgICBlbmFibGVTaXplQ2hlY2tzOiB0cnVlLFxuICAgICAgICBlbmFibGVEZXBlbmRlbmN5Q2hlY2tzOiB0cnVlLFxuICAgICAgICBtYXhCdWlsZFRpbWU6IDMwMDAwLCAvLyAzMCBzZWNvbmRzXG4gICAgICAgIG1heEJ1bmRsZVNpemU6IDEwICogMTAyNCAqIDEwMjQsIC8vIDEwTUJcbiAgICAgICAgLi4uY29uZmlnLnZhbGlkYXRpb25Db25maWdcbiAgICAgIH07XG4gICAgICB0aGlzLnZhbGlkYXRvciA9IG5ldyBCdWlsZFZhbGlkYXRvcih2YWxpZGF0aW9uQ29uZmlnKTtcbiAgICB9XG4gICAgXG4gICAgLy8gSW5pdGlhbGl6ZSByZXBvcnRlciBpZiBlbmFibGVkXG4gICAgaWYgKGNvbmZpZy5lbmFibGVSZXBvcnRpbmcpIHtcbiAgICAgIGNvbnN0IHJlcG9ydENvbmZpZzogUmVwb3J0Q29uZmlnID0ge1xuICAgICAgICBvdXRwdXREaXI6IHBhdGguam9pbihjb25maWcucm9vdERpciwgJ2J1aWxkLXJlcG9ydHMnKSxcbiAgICAgICAgZW5hYmxlSHRtbFJlcG9ydHM6IHRydWUsXG4gICAgICAgIGVuYWJsZUpzb25SZXBvcnRzOiB0cnVlLFxuICAgICAgICBlbmFibGVDb25zb2xlUmVwb3J0czogdHJ1ZSxcbiAgICAgICAgcmV0YWluUmVwb3J0czogMTAsXG4gICAgICAgIC4uLmNvbmZpZy5yZXBvcnRDb25maWdcbiAgICAgIH07XG4gICAgICB0aGlzLnJlcG9ydGVyID0gbmV3IEJ1aWxkUmVwb3J0ZXIocmVwb3J0Q29uZmlnKTtcbiAgICB9XG4gIH1cblxuICBhc3luYyBpbml0aWFsaXplKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnNvbGUubG9nKCdJbml0aWFsaXppbmcgYnVpbGQgbWFuYWdlci4uLicpO1xuICAgIGF3YWl0IHRoaXMuZGlzY292ZXJMYW1iZGFGdW5jdGlvbnMoKTtcbiAgICBjb25zb2xlLmxvZyhgRGlzY292ZXJlZCAke3RoaXMubGFtYmRhRnVuY3Rpb25zLnNpemV9IExhbWJkYSBmdW5jdGlvbnNgKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZGlzY292ZXJMYW1iZGFGdW5jdGlvbnMoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgY29uc3QgbGFtYmRhc0RpciA9IHBhdGguam9pbih0aGlzLmNvbmZpZy5yb290RGlyLCAnc3JjL2xhbWJkYXMnKTtcbiAgICBcbiAgICB0cnkge1xuICAgICAgY29uc3QgZW50cmllcyA9IGF3YWl0IGZzLnJlYWRkaXIobGFtYmRhc0RpciwgeyB3aXRoRmlsZVR5cGVzOiB0cnVlIH0pO1xuICAgICAgXG4gICAgICBmb3IgKGNvbnN0IGVudHJ5IG9mIGVudHJpZXMpIHtcbiAgICAgICAgaWYgKGVudHJ5LmlzRGlyZWN0b3J5KCkpIHtcbiAgICAgICAgICBjb25zdCBmdW5jdGlvblBhdGggPSBwYXRoLmpvaW4obGFtYmRhc0RpciwgZW50cnkubmFtZSk7XG4gICAgICAgICAgY29uc3QgcGFja2FnZUpzb25QYXRoID0gcGF0aC5qb2luKGZ1bmN0aW9uUGF0aCwgJ3BhY2thZ2UuanNvbicpO1xuICAgICAgICAgIFxuICAgICAgICAgIGxldCBoYXNQYWNrYWdlSnNvbiA9IGZhbHNlO1xuICAgICAgICAgIGxldCBsYXN0TW9kaWZpZWQgPSBuZXcgRGF0ZSgpO1xuICAgICAgICAgIFxuICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICBjb25zdCBzdGF0cyA9IGF3YWl0IGZzLnN0YXQocGFja2FnZUpzb25QYXRoKTtcbiAgICAgICAgICAgIGhhc1BhY2thZ2VKc29uID0gdHJ1ZTtcbiAgICAgICAgICAgIGxhc3RNb2RpZmllZCA9IHN0YXRzLm10aW1lO1xuICAgICAgICAgIH0gY2F0Y2gge1xuICAgICAgICAgICAgLy8gTm8gcGFja2FnZS5qc29uLCBjaGVjayBmb3Igc291cmNlIGZpbGVzXG4gICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICBjb25zdCBzcmNQYXRoID0gcGF0aC5qb2luKGZ1bmN0aW9uUGF0aCwgJ3NyYycpO1xuICAgICAgICAgICAgICBjb25zdCBzcmNTdGF0cyA9IGF3YWl0IGZzLnN0YXQoc3JjUGF0aCk7XG4gICAgICAgICAgICAgIGxhc3RNb2RpZmllZCA9IHNyY1N0YXRzLm10aW1lO1xuICAgICAgICAgICAgfSBjYXRjaCB7XG4gICAgICAgICAgICAgIGNvbnRpbnVlOyAvLyBTa2lwIGlmIG5vIHNyYyBkaXJlY3RvcnlcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG5cbiAgICAgICAgICB0aGlzLmxhbWJkYUZ1bmN0aW9ucy5zZXQoZW50cnkubmFtZSwge1xuICAgICAgICAgICAgbmFtZTogZW50cnkubmFtZSxcbiAgICAgICAgICAgIHBhdGg6IGZ1bmN0aW9uUGF0aCxcbiAgICAgICAgICAgIHBhY2thZ2VKc29uUGF0aCxcbiAgICAgICAgICAgIGhhc1BhY2thZ2VKc29uLFxuICAgICAgICAgICAgbGFzdE1vZGlmaWVkXG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignRXJyb3IgZGlzY292ZXJpbmcgTGFtYmRhIGZ1bmN0aW9uczonLCBlcnJvcik7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH1cblxuICBhc3luYyBidWlsZEFsbCgpOiBQcm9taXNlPEJ1aWxkUmVzdWx0W10+IHtcbiAgICBjb25zb2xlLmxvZygnQnVpbGRpbmcgYWxsIExhbWJkYSBmdW5jdGlvbnMuLi4nKTtcbiAgICBjb25zdCBmdW5jdGlvbk5hbWVzID0gQXJyYXkuZnJvbSh0aGlzLmxhbWJkYUZ1bmN0aW9ucy5rZXlzKCkpO1xuICAgIFxuICAgIGxldCByZXN1bHRzOiBCdWlsZFJlc3VsdFtdO1xuICAgIGlmICh0aGlzLmNvbmZpZy5wYXJhbGxlbEJ1aWxkcykge1xuICAgICAgcmVzdWx0cyA9IGF3YWl0IHRoaXMuYnVpbGRQYXJhbGxlbChmdW5jdGlvbk5hbWVzKTtcbiAgICB9IGVsc2Uge1xuICAgICAgcmVzdWx0cyA9IGF3YWl0IHRoaXMuYnVpbGRTZXF1ZW50aWFsKGZ1bmN0aW9uTmFtZXMpO1xuICAgIH1cbiAgICBcbiAgICAvLyBHZW5lcmF0ZSByZXBvcnQgaWYgZW5hYmxlZFxuICAgIGlmICh0aGlzLnJlcG9ydGVyKSB7XG4gICAgICBjb25zdCB2YWxpZGF0aW9ucyA9IGF3YWl0IHRoaXMudmFsaWRhdGVSZXN1bHRzKHJlc3VsdHMpO1xuICAgICAgYXdhaXQgdGhpcy5yZXBvcnRlci5nZW5lcmF0ZVJlcG9ydChyZXN1bHRzLCB2YWxpZGF0aW9ucyk7XG4gICAgfVxuICAgIFxuICAgIHJldHVybiByZXN1bHRzO1xuICB9XG5cbiAgYXN5bmMgYnVpbGRGdW5jdGlvbihmdW5jdGlvbk5hbWU6IHN0cmluZyk6IFByb21pc2U8QnVpbGRSZXN1bHQ+IHtcbiAgICBjb25zdCBsYW1iZGFGdW5jdGlvbiA9IHRoaXMubGFtYmRhRnVuY3Rpb25zLmdldChmdW5jdGlvbk5hbWUpO1xuICAgIGlmICghbGFtYmRhRnVuY3Rpb24pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgTGFtYmRhIGZ1bmN0aW9uICcke2Z1bmN0aW9uTmFtZX0nIG5vdCBmb3VuZGApO1xuICAgIH1cblxuICAgIGNvbnNvbGUubG9nKGBCdWlsZGluZyAke2Z1bmN0aW9uTmFtZX0uLi5gKTtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZXhlY3V0ZUJ1aWxkKGxhbWJkYUZ1bmN0aW9uKTtcbiAgICAgIGNvbnN0IGJ1aWxkVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBcbiAgICAgIGNvbnN0IGJ1aWxkUmVzdWx0OiBCdWlsZFJlc3VsdCA9IHtcbiAgICAgICAgc3VjY2VzczogcmVzdWx0LnN1Y2Nlc3MsXG4gICAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgICAgYnVpbGRUaW1lLFxuICAgICAgICBlcnJvcnM6IHJlc3VsdC5lcnJvcnMsXG4gICAgICAgIHdhcm5pbmdzOiByZXN1bHQud2FybmluZ3MsXG4gICAgICAgIG91dHB1dFBhdGg6IHJlc3VsdC5vdXRwdXRQYXRoLFxuICAgICAgICB0aW1lc3RhbXA6IG5ldyBEYXRlKClcbiAgICAgIH07XG5cbiAgICAgIC8vIFVwZGF0ZSBjYWNoZSBhbmQgbGFzdCBidWlsdCB0aW1lXG4gICAgICB0aGlzLmJ1aWxkQ2FjaGUuc2V0KGZ1bmN0aW9uTmFtZSwgYnVpbGRSZXN1bHQpO1xuICAgICAgaWYgKHJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgIGxhbWJkYUZ1bmN0aW9uLmxhc3RCdWlsdCA9IG5ldyBEYXRlKCk7XG4gICAgICB9XG5cbiAgICAgIC8vIFZhbGlkYXRlIGJ1aWxkIGlmIGVuYWJsZWRcbiAgICAgIGlmICh0aGlzLnZhbGlkYXRvciAmJiByZXN1bHQuc3VjY2Vzcykge1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnN0IHZhbGlkYXRpb24gPSBhd2FpdCB0aGlzLnZhbGlkYXRvci52YWxpZGF0ZUJ1aWxkKGJ1aWxkUmVzdWx0KTtcbiAgICAgICAgICB0aGlzLmVtaXQoJ2J1aWxkVmFsaWRhdGVkJywgdmFsaWRhdGlvbik7XG4gICAgICAgIH0gY2F0Y2ggKHZhbGlkYXRpb25FcnJvcikge1xuICAgICAgICAgIGNvbnNvbGUud2FybihgVmFsaWRhdGlvbiBmYWlsZWQgZm9yICR7ZnVuY3Rpb25OYW1lfTpgLCB2YWxpZGF0aW9uRXJyb3IpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHRoaXMuZW1pdCgnYnVpbGRDb21wbGV0ZScsIGJ1aWxkUmVzdWx0KTtcbiAgICAgIHJldHVybiBidWlsZFJlc3VsdDtcblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBjb25zdCBidWlsZFRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgY29uc3QgYnVpbGRSZXN1bHQ6IEJ1aWxkUmVzdWx0ID0ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgICBidWlsZFRpbWUsXG4gICAgICAgIGVycm9yczogW2Vycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKV0sXG4gICAgICAgIHdhcm5pbmdzOiBbXSxcbiAgICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpXG4gICAgICB9O1xuXG4gICAgICB0aGlzLmVtaXQoJ2J1aWxkQ29tcGxldGUnLCBidWlsZFJlc3VsdCk7XG4gICAgICByZXR1cm4gYnVpbGRSZXN1bHQ7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBidWlsZFBhcmFsbGVsKGZ1bmN0aW9uTmFtZXM6IHN0cmluZ1tdKTogUHJvbWlzZTxCdWlsZFJlc3VsdFtdPiB7XG4gICAgY29uc3QgcmVzdWx0czogQnVpbGRSZXN1bHRbXSA9IFtdO1xuICAgIGNvbnN0IGJhdGNoZXMgPSB0aGlzLmNyZWF0ZUJhdGNoZXMoZnVuY3Rpb25OYW1lcywgdGhpcy5jb25maWcubWF4UGFyYWxsZWxCdWlsZHMpO1xuXG4gICAgZm9yIChjb25zdCBiYXRjaCBvZiBiYXRjaGVzKSB7XG4gICAgICBjb25zdCBiYXRjaFByb21pc2VzID0gYmF0Y2gubWFwKG5hbWUgPT4gdGhpcy5idWlsZEZ1bmN0aW9uKG5hbWUpKTtcbiAgICAgIGNvbnN0IGJhdGNoUmVzdWx0cyA9IGF3YWl0IFByb21pc2UuYWxsKGJhdGNoUHJvbWlzZXMpO1xuICAgICAgcmVzdWx0cy5wdXNoKC4uLmJhdGNoUmVzdWx0cyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlc3VsdHM7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGJ1aWxkU2VxdWVudGlhbChmdW5jdGlvbk5hbWVzOiBzdHJpbmdbXSk6IFByb21pc2U8QnVpbGRSZXN1bHRbXT4ge1xuICAgIGNvbnN0IHJlc3VsdHM6IEJ1aWxkUmVzdWx0W10gPSBbXTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IGZ1bmN0aW9uTmFtZSBvZiBmdW5jdGlvbk5hbWVzKSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmJ1aWxkRnVuY3Rpb24oZnVuY3Rpb25OYW1lKTtcbiAgICAgIHJlc3VsdHMucHVzaChyZXN1bHQpO1xuICAgIH1cblxuICAgIHJldHVybiByZXN1bHRzO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVCYXRjaGVzPFQ+KGl0ZW1zOiBUW10sIGJhdGNoU2l6ZTogbnVtYmVyKTogVFtdW10ge1xuICAgIGNvbnN0IGJhdGNoZXM6IFRbXVtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpdGVtcy5sZW5ndGg7IGkgKz0gYmF0Y2hTaXplKSB7XG4gICAgICBiYXRjaGVzLnB1c2goaXRlbXMuc2xpY2UoaSwgaSArIGJhdGNoU2l6ZSkpO1xuICAgIH1cbiAgICByZXR1cm4gYmF0Y2hlcztcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZXhlY3V0ZUJ1aWxkKGxhbWJkYUZ1bmN0aW9uOiBMYW1iZGFGdW5jdGlvbik6IFByb21pc2U8e1xuICAgIHN1Y2Nlc3M6IGJvb2xlYW47XG4gICAgZXJyb3JzOiBzdHJpbmdbXTtcbiAgICB3YXJuaW5nczogc3RyaW5nW107XG4gICAgb3V0cHV0UGF0aD86IHN0cmluZztcbiAgfT4ge1xuICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSkgPT4ge1xuICAgICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgY29uc3Qgd2FybmluZ3M6IHN0cmluZ1tdID0gW107XG4gICAgICBcbiAgICAgIC8vIFNldCB1cCBlbnZpcm9ubWVudCB3aXRoIHJvb3Qgbm9kZV9tb2R1bGVzIGluIFBBVEhcbiAgICAgIGNvbnN0IGVudiA9IHtcbiAgICAgICAgLi4ucHJvY2Vzcy5lbnYsXG4gICAgICAgIFBBVEg6IGAke3BhdGguam9pbih0aGlzLmNvbmZpZy5yb290RGlyLCAnbm9kZV9tb2R1bGVzLy5iaW4nKX06JHtwcm9jZXNzLmVudi5QQVRIfWBcbiAgICAgIH07XG5cbiAgICAgIGNvbnN0IGJ1aWxkUHJvY2VzcyA9IHNwYXduKCducG0nLCBbJ3J1bicsICdidWlsZCddLCB7XG4gICAgICAgIGN3ZDogbGFtYmRhRnVuY3Rpb24ucGF0aCxcbiAgICAgICAgZW52LFxuICAgICAgICBzdGRpbzogWydwaXBlJywgJ3BpcGUnLCAncGlwZSddXG4gICAgICB9KTtcblxuICAgICAgdGhpcy5hY3RpdmVCdWlsZFByb2Nlc3Nlcy5zZXQobGFtYmRhRnVuY3Rpb24ubmFtZSwgYnVpbGRQcm9jZXNzKTtcblxuICAgICAgbGV0IHN0ZG91dCA9ICcnO1xuICAgICAgbGV0IHN0ZGVyciA9ICcnO1xuXG4gICAgICBidWlsZFByb2Nlc3Muc3Rkb3V0Py5vbignZGF0YScsIChkYXRhKSA9PiB7XG4gICAgICAgIHN0ZG91dCArPSBkYXRhLnRvU3RyaW5nKCk7XG4gICAgICB9KTtcblxuICAgICAgYnVpbGRQcm9jZXNzLnN0ZGVycj8ub24oJ2RhdGEnLCAoZGF0YSkgPT4ge1xuICAgICAgICBzdGRlcnIgKz0gZGF0YS50b1N0cmluZygpO1xuICAgICAgfSk7XG5cbiAgICAgIGJ1aWxkUHJvY2Vzcy5vbignY2xvc2UnLCAoY29kZSkgPT4ge1xuICAgICAgICB0aGlzLmFjdGl2ZUJ1aWxkUHJvY2Vzc2VzLmRlbGV0ZShsYW1iZGFGdW5jdGlvbi5uYW1lKTtcblxuICAgICAgICBpZiAoY29kZSA9PT0gMCkge1xuICAgICAgICAgIGNvbnN0IG91dHB1dFBhdGggPSBwYXRoLmpvaW4obGFtYmRhRnVuY3Rpb24ucGF0aCwgJ2Rpc3QnKTtcbiAgICAgICAgICByZXNvbHZlKHtcbiAgICAgICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgICAgICBlcnJvcnM6IFtdLFxuICAgICAgICAgICAgd2FybmluZ3M6IHRoaXMucGFyc2VXYXJuaW5ncyhzdGRvdXQpLFxuICAgICAgICAgICAgb3V0cHV0UGF0aFxuICAgICAgICAgIH0pO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGVycm9ycy5wdXNoKGBCdWlsZCBmYWlsZWQgd2l0aCBleGl0IGNvZGUgJHtjb2RlfWApO1xuICAgICAgICAgIGlmIChzdGRlcnIpIHtcbiAgICAgICAgICAgIGVycm9ycy5wdXNoKC4uLnRoaXMucGFyc2VFcnJvcnMoc3RkZXJyKSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGlmIChzdGRvdXQpIHtcbiAgICAgICAgICAgIGVycm9ycy5wdXNoKC4uLnRoaXMucGFyc2VFcnJvcnMoc3Rkb3V0KSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIFxuICAgICAgICAgIHJlc29sdmUoe1xuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICBlcnJvcnMsXG4gICAgICAgICAgICB3YXJuaW5nczogdGhpcy5wYXJzZVdhcm5pbmdzKHN0ZG91dClcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIGJ1aWxkUHJvY2Vzcy5vbignZXJyb3InLCAoZXJyb3IpID0+IHtcbiAgICAgICAgdGhpcy5hY3RpdmVCdWlsZFByb2Nlc3Nlcy5kZWxldGUobGFtYmRhRnVuY3Rpb24ubmFtZSk7XG4gICAgICAgIHJlc29sdmUoe1xuICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgIGVycm9yczogW2BQcm9jZXNzIGVycm9yOiAke2Vycm9yLm1lc3NhZ2V9YF0sXG4gICAgICAgICAgd2FybmluZ3M6IFtdXG4gICAgICAgIH0pO1xuICAgICAgfSk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHBhcnNlRXJyb3JzKG91dHB1dDogc3RyaW5nKTogc3RyaW5nW10ge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcbiAgICBjb25zdCBsaW5lcyA9IG91dHB1dC5zcGxpdCgnXFxuJyk7XG4gICAgXG4gICAgZm9yIChjb25zdCBsaW5lIG9mIGxpbmVzKSB7XG4gICAgICBpZiAobGluZS5pbmNsdWRlcygnZXJyb3InKSB8fCBsaW5lLmluY2x1ZGVzKCdFcnJvcicpIHx8IGxpbmUuaW5jbHVkZXMoJ0VSUk9SJykpIHtcbiAgICAgICAgZXJyb3JzLnB1c2gobGluZS50cmltKCkpO1xuICAgICAgfVxuICAgIH1cbiAgICBcbiAgICByZXR1cm4gZXJyb3JzO1xuICB9XG5cbiAgcHJpdmF0ZSBwYXJzZVdhcm5pbmdzKG91dHB1dDogc3RyaW5nKTogc3RyaW5nW10ge1xuICAgIGNvbnN0IHdhcm5pbmdzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IGxpbmVzID0gb3V0cHV0LnNwbGl0KCdcXG4nKTtcbiAgICBcbiAgICBmb3IgKGNvbnN0IGxpbmUgb2YgbGluZXMpIHtcbiAgICAgIGlmIChsaW5lLmluY2x1ZGVzKCd3YXJuaW5nJykgfHwgbGluZS5pbmNsdWRlcygnV2FybmluZycpIHx8IGxpbmUuaW5jbHVkZXMoJ1dBUk4nKSkge1xuICAgICAgICB3YXJuaW5ncy5wdXNoKGxpbmUudHJpbSgpKTtcbiAgICAgIH1cbiAgICB9XG4gICAgXG4gICAgcmV0dXJuIHdhcm5pbmdzO1xuICB9XG5cbiAgYXN5bmMgbmVlZHNSZWJ1aWxkKGZ1bmN0aW9uTmFtZTogc3RyaW5nKTogUHJvbWlzZTxib29sZWFuPiB7XG4gICAgY29uc3QgbGFtYmRhRnVuY3Rpb24gPSB0aGlzLmxhbWJkYUZ1bmN0aW9ucy5nZXQoZnVuY3Rpb25OYW1lKTtcbiAgICBpZiAoIWxhbWJkYUZ1bmN0aW9uIHx8ICFsYW1iZGFGdW5jdGlvbi5sYXN0QnVpbHQpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cblxuICAgIHRyeSB7XG4gICAgICBjb25zdCBzcmNQYXRoID0gcGF0aC5qb2luKGxhbWJkYUZ1bmN0aW9uLnBhdGgsICdzcmMnKTtcbiAgICAgIGNvbnN0IHNyY1N0YXRzID0gYXdhaXQgZnMuc3RhdChzcmNQYXRoKTtcbiAgICAgIHJldHVybiBzcmNTdGF0cy5tdGltZSA+IGxhbWJkYUZ1bmN0aW9uLmxhc3RCdWlsdDtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgfVxuXG4gIGFzeW5jIGJ1aWxkTW9kaWZpZWQoKTogUHJvbWlzZTxCdWlsZFJlc3VsdFtdPiB7XG4gICAgY29uc3QgbW9kaWZpZWRGdW5jdGlvbnM6IHN0cmluZ1tdID0gW107XG4gICAgXG4gICAgZm9yIChjb25zdCBbbmFtZSwgbGFtYmRhRnVuY3Rpb25dIG9mIHRoaXMubGFtYmRhRnVuY3Rpb25zKSB7XG4gICAgICBpZiAoYXdhaXQgdGhpcy5uZWVkc1JlYnVpbGQobmFtZSkpIHtcbiAgICAgICAgbW9kaWZpZWRGdW5jdGlvbnMucHVzaChuYW1lKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAobW9kaWZpZWRGdW5jdGlvbnMubGVuZ3RoID09PSAwKSB7XG4gICAgICBjb25zb2xlLmxvZygnTm8gZnVuY3Rpb25zIG5lZWQgcmVidWlsZGluZycpO1xuICAgICAgcmV0dXJuIFtdO1xuICAgIH1cblxuICAgIGNvbnNvbGUubG9nKGBCdWlsZGluZyAke21vZGlmaWVkRnVuY3Rpb25zLmxlbmd0aH0gbW9kaWZpZWQgZnVuY3Rpb25zOiAke21vZGlmaWVkRnVuY3Rpb25zLmpvaW4oJywgJyl9YCk7XG4gICAgXG4gICAgaWYgKHRoaXMuY29uZmlnLnBhcmFsbGVsQnVpbGRzKSB7XG4gICAgICByZXR1cm4gdGhpcy5idWlsZFBhcmFsbGVsKG1vZGlmaWVkRnVuY3Rpb25zKTtcbiAgICB9IGVsc2Uge1xuICAgICAgcmV0dXJuIHRoaXMuYnVpbGRTZXF1ZW50aWFsKG1vZGlmaWVkRnVuY3Rpb25zKTtcbiAgICB9XG4gIH1cblxuICBnZXRCdWlsZEhpc3RvcnkoKTogQnVpbGRSZXN1bHRbXSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5idWlsZENhY2hlLnZhbHVlcygpKS5zb3J0KChhLCBiKSA9PiBcbiAgICAgIGIudGltZXN0YW1wLmdldFRpbWUoKSAtIGEudGltZXN0YW1wLmdldFRpbWUoKVxuICAgICk7XG4gIH1cblxuICBnZXRBY3RpdmVCdWlsZFByb2Nlc3NlcygpOiBzdHJpbmdbXSB7XG4gICAgcmV0dXJuIEFycmF5LmZyb20odGhpcy5hY3RpdmVCdWlsZFByb2Nlc3Nlcy5rZXlzKCkpO1xuICB9XG5cbiAgYXN5bmMgY2FuY2VsQnVpbGQoZnVuY3Rpb25OYW1lOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICBjb25zdCBwcm9jZXNzID0gdGhpcy5hY3RpdmVCdWlsZFByb2Nlc3Nlcy5nZXQoZnVuY3Rpb25OYW1lKTtcbiAgICBpZiAocHJvY2Vzcykge1xuICAgICAgcHJvY2Vzcy5raWxsKCdTSUdURVJNJyk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgYXN5bmMgY2FuY2VsQWxsQnVpbGRzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IHByb2Nlc3NlcyA9IEFycmF5LmZyb20odGhpcy5hY3RpdmVCdWlsZFByb2Nlc3Nlcy52YWx1ZXMoKSk7XG4gICAgcHJvY2Vzc2VzLmZvckVhY2gocHJvY2VzcyA9PiBwcm9jZXNzLmtpbGwoJ1NJR1RFUk0nKSk7XG4gICAgdGhpcy5hY3RpdmVCdWlsZFByb2Nlc3Nlcy5jbGVhcigpO1xuICB9XG5cbiAgZ2V0TGFtYmRhRnVuY3Rpb25zKCk6IExhbWJkYUZ1bmN0aW9uW10ge1xuICAgIHJldHVybiBBcnJheS5mcm9tKHRoaXMubGFtYmRhRnVuY3Rpb25zLnZhbHVlcygpKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgdmFsaWRhdGVSZXN1bHRzKHJlc3VsdHM6IEJ1aWxkUmVzdWx0W10pOiBQcm9taXNlPFZhbGlkYXRpb25SZXN1bHRbXT4ge1xuICAgIGlmICghdGhpcy52YWxpZGF0b3IpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG5cbiAgICBjb25zdCB2YWxpZGF0aW9uczogVmFsaWRhdGlvblJlc3VsdFtdID0gW107XG4gICAgXG4gICAgZm9yIChjb25zdCByZXN1bHQgb2YgcmVzdWx0cykge1xuICAgICAgaWYgKHJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgY29uc3QgdmFsaWRhdGlvbiA9IGF3YWl0IHRoaXMudmFsaWRhdG9yLnZhbGlkYXRlQnVpbGQocmVzdWx0KTtcbiAgICAgICAgICB2YWxpZGF0aW9ucy5wdXNoKHZhbGlkYXRpb24pO1xuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgIGNvbnNvbGUud2FybihgVmFsaWRhdGlvbiBmYWlsZWQgZm9yICR7cmVzdWx0LmZ1bmN0aW9uTmFtZX06YCwgZXJyb3IpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHZhbGlkYXRpb25zO1xuICB9XG59Il19