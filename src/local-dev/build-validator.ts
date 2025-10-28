import { promises as fs } from 'fs';
import path from 'path';
import { BuildResult } from './build-manager';

export interface ValidationResult {
  isValid: boolean;
  functionName: string;
  checks: ValidationCheck[];
  score: number;
  timestamp: Date;
}

export interface ValidationCheck {
  name: string;
  passed: boolean;
  message: string;
  severity: 'error' | 'warning' | 'info';
  suggestion?: string;
}

export interface BuildValidationConfig {
  rootDir: string;
  enablePerformanceChecks: boolean;
  enableSizeChecks: boolean;
  enableDependencyChecks: boolean;
  maxBuildTime: number;
  maxBundleSize: number;
}

export class BuildValidator {
  private config: BuildValidationConfig;

  constructor(config: BuildValidationConfig) {
    this.config = config;
  }

  async validateBuild(result: BuildResult): Promise<ValidationResult> {
    const checks: ValidationCheck[] = [];
    
    // Basic build success check
    checks.push({
      name: 'Build Success',
      passed: result.success,
      message: result.success ? 'Build completed successfully' : 'Build failed',
      severity: result.success ? 'info' : 'error',
      suggestion: result.success ? undefined : 'Check build errors and fix compilation issues'
    });

    // Error analysis
    if (result.errors.length > 0) {
      checks.push(...this.analyzeErrors(result.errors));
    }

    // Warning analysis
    if (result.warnings.length > 0) {
      checks.push(...this.analyzeWarnings(result.warnings));
    }

    // Performance checks
    if (this.config.enablePerformanceChecks) {
      checks.push(...await this.performanceChecks(result));
    }

    // Size checks
    if (this.config.enableSizeChecks && result.outputPath) {
      checks.push(...await this.sizeChecks(result));
    }

    // Dependency checks
    if (this.config.enableDependencyChecks) {
      checks.push(...await this.dependencyChecks(result));
    }

    // Output validation
    if (result.outputPath) {
      checks.push(...await this.outputValidation(result));
    }

    // Calculate overall score
    const score = this.calculateScore(checks);

    return {
      isValid: result.success && checks.filter(c => c.severity === 'error').length === 0,
      functionName: result.functionName,
      checks,
      score,
      timestamp: new Date()
    };
  }

  private analyzeErrors(errors: string[]): ValidationCheck[] {
    const checks: ValidationCheck[] = [];
    
    for (const error of errors) {
      const analysis = this.analyzeError(error);
      checks.push({
        name: 'Error Analysis',
        passed: false,
        message: error,
        severity: 'error',
        suggestion: analysis.suggestion
      });
    }

    return checks;
  }

  private analyzeError(error: string): { type: string; suggestion: string } {
    // TypeScript compilation errors
    if (error.includes('TS')) {
      if (error.includes('TS2307')) {
        return {
          type: 'module_not_found',
          suggestion: 'Install missing dependency or check import path'
        };
      }
      if (error.includes('TS2304')) {
        return {
          type: 'type_not_found',
          suggestion: 'Install type definitions or check type imports'
        };
      }
      if (error.includes('TS2322')) {
        return {
          type: 'type_mismatch',
          suggestion: 'Fix type assignment or add type assertion'
        };
      }
      return {
        type: 'typescript_error',
        suggestion: 'Fix TypeScript compilation error'
      };
    }

    // Webpack errors
    if (error.includes('webpack')) {
      if (error.includes('Module not found')) {
        return {
          type: 'webpack_module_not_found',
          suggestion: 'Check module path and ensure dependency is installed'
        };
      }
      return {
        type: 'webpack_error',
        suggestion: 'Check webpack configuration and dependencies'
      };
    }

    // NPM/Node errors
    if (error.includes('npm') || error.includes('node')) {
      return {
        type: 'npm_error',
        suggestion: 'Check package.json and run npm install'
      };
    }

    return {
      type: 'unknown_error',
      suggestion: 'Review error message and check build configuration'
    };
  }

  private analyzeWarnings(warnings: string[]): ValidationCheck[] {
    const checks: ValidationCheck[] = [];
    
    for (const warning of warnings) {
      checks.push({
        name: 'Warning Analysis',
        passed: true,
        message: warning,
        severity: 'warning',
        suggestion: this.getWarningSuggestion(warning)
      });
    }

    return checks;
  }

  private getWarningSuggestion(warning: string): string {
    if (warning.includes('deprecated')) {
      return 'Update to newer version of the deprecated package';
    }
    if (warning.includes('unused')) {
      return 'Remove unused imports or variables';
    }
    if (warning.includes('size')) {
      return 'Consider code splitting or removing unused dependencies';
    }
    return 'Review warning and consider fixing if applicable';
  }

  private async performanceChecks(result: BuildResult): Promise<ValidationCheck[]> {
    const checks: ValidationCheck[] = [];
    
    // Build time check
    const buildTimeCheck: ValidationCheck = {
      name: 'Build Time',
      passed: result.buildTime <= this.config.maxBuildTime,
      message: `Build completed in ${result.buildTime}ms`,
      severity: result.buildTime <= this.config.maxBuildTime ? 'info' : 'warning',
      suggestion: result.buildTime > this.config.maxBuildTime 
        ? 'Consider optimizing build configuration or reducing dependencies'
        : undefined
    };
    checks.push(buildTimeCheck);

    return checks;
  }

  private async sizeChecks(result: BuildResult): Promise<ValidationCheck[]> {
    const checks: ValidationCheck[] = [];
    
    if (!result.outputPath) {
      return checks;
    }

    try {
      const bundleSize = await this.getBundleSize(result.outputPath);
      
      const sizeCheck: ValidationCheck = {
        name: 'Bundle Size',
        passed: bundleSize <= this.config.maxBundleSize,
        message: `Bundle size: ${this.formatBytes(bundleSize)}`,
        severity: bundleSize <= this.config.maxBundleSize ? 'info' : 'warning',
        suggestion: bundleSize > this.config.maxBundleSize
          ? 'Consider removing unused dependencies or implementing code splitting'
          : undefined
      };
      checks.push(sizeCheck);

    } catch (error) {
      checks.push({
        name: 'Bundle Size',
        passed: false,
        message: 'Could not determine bundle size',
        severity: 'warning',
        suggestion: 'Check if build output exists and is accessible'
      });
    }

    return checks;
  }

  private async dependencyChecks(result: BuildResult): Promise<ValidationCheck[]> {
    const checks: ValidationCheck[] = [];
    
    try {
      const functionPath = path.dirname(result.outputPath || '');
      const packageJsonPath = path.join(functionPath, '..', 'package.json');
      
      const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf-8'));
      
      // Check for security vulnerabilities (basic check)
      const vulnerablePackages = await this.checkVulnerablePackages(packageJson);
      if (vulnerablePackages.length > 0) {
        checks.push({
          name: 'Security Check',
          passed: false,
          message: `Found ${vulnerablePackages.length} potentially vulnerable packages`,
          severity: 'warning',
          suggestion: 'Run npm audit and update vulnerable packages'
        });
      } else {
        checks.push({
          name: 'Security Check',
          passed: true,
          message: 'No known vulnerable packages detected',
          severity: 'info'
        });
      }

      // Check for outdated packages
      const outdatedPackages = await this.checkOutdatedPackages(packageJson);
      if (outdatedPackages.length > 0) {
        checks.push({
          name: 'Dependency Updates',
          passed: true,
          message: `${outdatedPackages.length} packages may have updates available`,
          severity: 'info',
          suggestion: 'Consider updating packages to latest versions'
        });
      }

    } catch (error) {
      checks.push({
        name: 'Dependency Check',
        passed: false,
        message: 'Could not analyze dependencies',
        severity: 'warning',
        suggestion: 'Ensure package.json exists and is valid'
      });
    }

    return checks;
  }

  private async outputValidation(result: BuildResult): Promise<ValidationCheck[]> {
    const checks: ValidationCheck[] = [];
    
    if (!result.outputPath) {
      return checks;
    }

    try {
      // Check if output directory exists
      const outputExists = await this.pathExists(result.outputPath);
      checks.push({
        name: 'Output Directory',
        passed: outputExists,
        message: outputExists ? 'Output directory created' : 'Output directory missing',
        severity: outputExists ? 'info' : 'error',
        suggestion: outputExists ? undefined : 'Check build configuration and permissions'
      });

      if (outputExists) {
        // Check for main handler file
        const handlerPath = path.join(result.outputPath, 'handler.js');
        const handlerExists = await this.pathExists(handlerPath);
        checks.push({
          name: 'Handler File',
          passed: handlerExists,
          message: handlerExists ? 'Handler file generated' : 'Handler file missing',
          severity: handlerExists ? 'info' : 'error',
          suggestion: handlerExists ? undefined : 'Check webpack configuration and entry point'
        });

        // Check for source maps (if enabled)
        const sourceMapPath = path.join(result.outputPath, 'handler.js.map');
        const sourceMapExists = await this.pathExists(sourceMapPath);
        if (sourceMapExists) {
          checks.push({
            name: 'Source Maps',
            passed: true,
            message: 'Source maps generated',
            severity: 'info'
          });
        }
      }

    } catch (error) {
      checks.push({
        name: 'Output Validation',
        passed: false,
        message: 'Could not validate build output',
        severity: 'error',
        suggestion: 'Check build process and file permissions'
      });
    }

    return checks;
  }

  private async getBundleSize(outputPath: string): Promise<number> {
    const handlerPath = path.join(outputPath, 'handler.js');
    const stats = await fs.stat(handlerPath);
    return stats.size;
  }

  private async pathExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  private async checkVulnerablePackages(packageJson: any): Promise<string[]> {
    // Basic check for known vulnerable packages
    // In a real implementation, this would integrate with npm audit or security databases
    const vulnerablePackages: string[] = [];
    const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };
    
    // Example checks for commonly vulnerable packages
    const knownVulnerable = [
      'lodash@4.17.15', // Example - would need real vulnerability database
      'moment@2.24.0'   // Example
    ];

    for (const [name, version] of Object.entries(dependencies)) {
      const packageSpec = `${name}@${version}`;
      if (knownVulnerable.some(vuln => packageSpec.includes(vuln))) {
        vulnerablePackages.push(name);
      }
    }

    return vulnerablePackages;
  }

  private async checkOutdatedPackages(packageJson: any): Promise<string[]> {
    // Basic check for potentially outdated packages
    // In a real implementation, this would check against npm registry
    const outdatedPackages: string[] = [];
    const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };
    
    for (const [name, version] of Object.entries(dependencies)) {
      if (typeof version === 'string' && version.startsWith('^') && version.includes('.0.0')) {
        // Very basic heuristic - packages at x.0.0 might have updates
        outdatedPackages.push(name);
      }
    }

    return outdatedPackages;
  }

  private calculateScore(checks: ValidationCheck[]): number {
    if (checks.length === 0) return 0;
    
    let totalScore = 0;
    let maxScore = 0;
    
    for (const check of checks) {
      let weight = 1;
      let points = 0;
      
      // Weight by severity
      switch (check.severity) {
        case 'error':
          weight = 3;
          points = check.passed ? 3 : 0;
          break;
        case 'warning':
          weight = 2;
          points = check.passed ? 2 : 1;
          break;
        case 'info':
          weight = 1;
          points = check.passed ? 1 : 0;
          break;
      }
      
      totalScore += points;
      maxScore += weight;
    }
    
    return maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  }
}