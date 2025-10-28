import { spawn, ChildProcess } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { BuildValidator, BuildValidationConfig, ValidationResult } from './build-validator';
import { BuildReporter, ReportConfig } from './build-reporter';

export interface BuildConfig {
  rootDir: string;
  lambdaDirs: string[];
  outputDir: string;
  watchMode: boolean;
  parallelBuilds: boolean;
  maxParallelBuilds: number;
  enableValidation: boolean;
  enableReporting: boolean;
  validationConfig?: Partial<BuildValidationConfig>;
  reportConfig?: Partial<ReportConfig>;
}

export interface BuildResult {
  success: boolean;
  functionName: string;
  buildTime: number;
  errors: string[];
  warnings: string[];
  outputPath?: string;
  timestamp: Date;
}

export interface LambdaFunction {
  name: string;
  path: string;
  packageJsonPath: string;
  hasPackageJson: boolean;
  lastModified: Date;
  lastBuilt?: Date;
}

export class BuildManager extends EventEmitter {
  private config: BuildConfig;
  private lambdaFunctions: Map<string, LambdaFunction> = new Map();
  private buildQueue: string[] = [];
  private activeBuildProcesses: Map<string, ChildProcess> = new Map();
  private buildCache: Map<string, BuildResult> = new Map();
  private validator?: BuildValidator;
  private reporter?: BuildReporter;

  constructor(config: BuildConfig) {
    super();
    this.config = config;
    
    // Initialize validator if enabled
    if (config.enableValidation) {
      const validationConfig: BuildValidationConfig = {
        rootDir: config.rootDir,
        enablePerformanceChecks: true,
        enableSizeChecks: true,
        enableDependencyChecks: true,
        maxBuildTime: 30000, // 30 seconds
        maxBundleSize: 10 * 1024 * 1024, // 10MB
        ...config.validationConfig
      };
      this.validator = new BuildValidator(validationConfig);
    }
    
    // Initialize reporter if enabled
    if (config.enableReporting) {
      const reportConfig: ReportConfig = {
        outputDir: path.join(config.rootDir, 'build-reports'),
        enableHtmlReports: true,
        enableJsonReports: true,
        enableConsoleReports: true,
        retainReports: 10,
        ...config.reportConfig
      };
      this.reporter = new BuildReporter(reportConfig);
    }
  }

  async initialize(): Promise<void> {
    console.log('Initializing build manager...');
    await this.discoverLambdaFunctions();
    console.log(`Discovered ${this.lambdaFunctions.size} Lambda functions`);
  }

  private async discoverLambdaFunctions(): Promise<void> {
    const lambdasDir = path.join(this.config.rootDir, 'src/lambdas');
    
    try {
      const entries = await fs.readdir(lambdasDir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const functionPath = path.join(lambdasDir, entry.name);
          const packageJsonPath = path.join(functionPath, 'package.json');
          
          let hasPackageJson = false;
          let lastModified = new Date();
          
          try {
            const stats = await fs.stat(packageJsonPath);
            hasPackageJson = true;
            lastModified = stats.mtime;
          } catch {
            // No package.json, check for source files
            try {
              const srcPath = path.join(functionPath, 'src');
              const srcStats = await fs.stat(srcPath);
              lastModified = srcStats.mtime;
            } catch {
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
    } catch (error) {
      console.error('Error discovering Lambda functions:', error);
      throw error;
    }
  }

  async buildAll(): Promise<BuildResult[]> {
    console.log('Building all Lambda functions...');
    const functionNames = Array.from(this.lambdaFunctions.keys());
    
    let results: BuildResult[];
    if (this.config.parallelBuilds) {
      results = await this.buildParallel(functionNames);
    } else {
      results = await this.buildSequential(functionNames);
    }
    
    // Generate report if enabled
    if (this.reporter) {
      const validations = await this.validateResults(results);
      await this.reporter.generateReport(results, validations);
    }
    
    return results;
  }

  async buildFunction(functionName: string): Promise<BuildResult> {
    const lambdaFunction = this.lambdaFunctions.get(functionName);
    if (!lambdaFunction) {
      throw new Error(`Lambda function '${functionName}' not found`);
    }

    console.log(`Building ${functionName}...`);
    const startTime = Date.now();

    try {
      const result = await this.executeBuild(lambdaFunction);
      const buildTime = Date.now() - startTime;
      
      const buildResult: BuildResult = {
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
        } catch (validationError) {
          console.warn(`Validation failed for ${functionName}:`, validationError);
        }
      }

      this.emit('buildComplete', buildResult);
      return buildResult;

    } catch (error) {
      const buildTime = Date.now() - startTime;
      const buildResult: BuildResult = {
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

  private async buildParallel(functionNames: string[]): Promise<BuildResult[]> {
    const results: BuildResult[] = [];
    const batches = this.createBatches(functionNames, this.config.maxParallelBuilds);

    for (const batch of batches) {
      const batchPromises = batch.map(name => this.buildFunction(name));
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }

    return results;
  }

  private async buildSequential(functionNames: string[]): Promise<BuildResult[]> {
    const results: BuildResult[] = [];
    
    for (const functionName of functionNames) {
      const result = await this.buildFunction(functionName);
      results.push(result);
    }

    return results;
  }

  private createBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  private async executeBuild(lambdaFunction: LambdaFunction): Promise<{
    success: boolean;
    errors: string[];
    warnings: string[];
    outputPath?: string;
  }> {
    return new Promise((resolve) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      
      // Set up environment with root node_modules in PATH
      const env = {
        ...process.env,
        PATH: `${path.join(this.config.rootDir, 'node_modules/.bin')}:${process.env.PATH}`
      };

      const buildProcess = spawn('npm', ['run', 'build'], {
        cwd: lambdaFunction.path,
        env,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      this.activeBuildProcesses.set(lambdaFunction.name, buildProcess);

      let stdout = '';
      let stderr = '';

      buildProcess.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      buildProcess.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      buildProcess.on('close', (code) => {
        this.activeBuildProcesses.delete(lambdaFunction.name);

        if (code === 0) {
          const outputPath = path.join(lambdaFunction.path, 'dist');
          resolve({
            success: true,
            errors: [],
            warnings: this.parseWarnings(stdout),
            outputPath
          });
        } else {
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

  private parseErrors(output: string): string[] {
    const errors: string[] = [];
    const lines = output.split('\n');
    
    for (const line of lines) {
      if (line.includes('error') || line.includes('Error') || line.includes('ERROR')) {
        errors.push(line.trim());
      }
    }
    
    return errors;
  }

  private parseWarnings(output: string): string[] {
    const warnings: string[] = [];
    const lines = output.split('\n');
    
    for (const line of lines) {
      if (line.includes('warning') || line.includes('Warning') || line.includes('WARN')) {
        warnings.push(line.trim());
      }
    }
    
    return warnings;
  }

  async needsRebuild(functionName: string): Promise<boolean> {
    const lambdaFunction = this.lambdaFunctions.get(functionName);
    if (!lambdaFunction || !lambdaFunction.lastBuilt) {
      return true;
    }

    try {
      const srcPath = path.join(lambdaFunction.path, 'src');
      const srcStats = await fs.stat(srcPath);
      return srcStats.mtime > lambdaFunction.lastBuilt;
    } catch {
      return true;
    }
  }

  async buildModified(): Promise<BuildResult[]> {
    const modifiedFunctions: string[] = [];
    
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
    } else {
      return this.buildSequential(modifiedFunctions);
    }
  }

  getBuildHistory(): BuildResult[] {
    return Array.from(this.buildCache.values()).sort((a, b) => 
      b.timestamp.getTime() - a.timestamp.getTime()
    );
  }

  getActiveBuildProcesses(): string[] {
    return Array.from(this.activeBuildProcesses.keys());
  }

  async cancelBuild(functionName: string): Promise<boolean> {
    const process = this.activeBuildProcesses.get(functionName);
    if (process) {
      process.kill('SIGTERM');
      return true;
    }
    return false;
  }

  async cancelAllBuilds(): Promise<void> {
    const processes = Array.from(this.activeBuildProcesses.values());
    processes.forEach(process => process.kill('SIGTERM'));
    this.activeBuildProcesses.clear();
  }

  getLambdaFunctions(): LambdaFunction[] {
    return Array.from(this.lambdaFunctions.values());
  }

  private async validateResults(results: BuildResult[]): Promise<ValidationResult[]> {
    if (!this.validator) {
      return [];
    }

    const validations: ValidationResult[] = [];
    
    for (const result of results) {
      if (result.success) {
        try {
          const validation = await this.validator.validateBuild(result);
          validations.push(validation);
        } catch (error) {
          console.warn(`Validation failed for ${result.functionName}:`, error);
        }
      }
    }

    return validations;
  }
}