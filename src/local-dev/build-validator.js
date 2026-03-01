"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BuildValidator = void 0;
const fs_1 = require("fs");
const path_1 = __importDefault(require("path"));
class BuildValidator {
    constructor(config) {
        this.config = config;
    }
    async validateBuild(result) {
        const checks = [];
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
    analyzeErrors(errors) {
        const checks = [];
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
    analyzeError(error) {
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
    analyzeWarnings(warnings) {
        const checks = [];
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
    getWarningSuggestion(warning) {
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
    async performanceChecks(result) {
        const checks = [];
        // Build time check
        const buildTimeCheck = {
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
    async sizeChecks(result) {
        const checks = [];
        if (!result.outputPath) {
            return checks;
        }
        try {
            const bundleSize = await this.getBundleSize(result.outputPath);
            const sizeCheck = {
                name: 'Bundle Size',
                passed: bundleSize <= this.config.maxBundleSize,
                message: `Bundle size: ${this.formatBytes(bundleSize)}`,
                severity: bundleSize <= this.config.maxBundleSize ? 'info' : 'warning',
                suggestion: bundleSize > this.config.maxBundleSize
                    ? 'Consider removing unused dependencies or implementing code splitting'
                    : undefined
            };
            checks.push(sizeCheck);
        }
        catch (error) {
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
    async dependencyChecks(result) {
        const checks = [];
        try {
            const functionPath = path_1.default.dirname(result.outputPath || '');
            const packageJsonPath = path_1.default.join(functionPath, '..', 'package.json');
            const packageJson = JSON.parse(await fs_1.promises.readFile(packageJsonPath, 'utf-8'));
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
            }
            else {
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
        }
        catch (error) {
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
    async outputValidation(result) {
        const checks = [];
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
                const handlerPath = path_1.default.join(result.outputPath, 'handler.js');
                const handlerExists = await this.pathExists(handlerPath);
                checks.push({
                    name: 'Handler File',
                    passed: handlerExists,
                    message: handlerExists ? 'Handler file generated' : 'Handler file missing',
                    severity: handlerExists ? 'info' : 'error',
                    suggestion: handlerExists ? undefined : 'Check webpack configuration and entry point'
                });
                // Check for source maps (if enabled)
                const sourceMapPath = path_1.default.join(result.outputPath, 'handler.js.map');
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
        }
        catch (error) {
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
    async getBundleSize(outputPath) {
        const handlerPath = path_1.default.join(outputPath, 'handler.js');
        const stats = await fs_1.promises.stat(handlerPath);
        return stats.size;
    }
    async pathExists(filePath) {
        try {
            await fs_1.promises.access(filePath);
            return true;
        }
        catch (_a) {
            return false;
        }
    }
    formatBytes(bytes) {
        if (bytes === 0)
            return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    async checkVulnerablePackages(packageJson) {
        // Basic check for known vulnerable packages
        // In a real implementation, this would integrate with npm audit or security databases
        const vulnerablePackages = [];
        const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };
        // Example checks for commonly vulnerable packages
        const knownVulnerable = [
            'lodash@4.17.15', // Example - would need real vulnerability database
            'moment@2.24.0' // Example
        ];
        for (const [name, version] of Object.entries(dependencies)) {
            const packageSpec = `${name}@${version}`;
            if (knownVulnerable.some(vuln => packageSpec.includes(vuln))) {
                vulnerablePackages.push(name);
            }
        }
        return vulnerablePackages;
    }
    async checkOutdatedPackages(packageJson) {
        // Basic check for potentially outdated packages
        // In a real implementation, this would check against npm registry
        const outdatedPackages = [];
        const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };
        for (const [name, version] of Object.entries(dependencies)) {
            if (typeof version === 'string' && version.startsWith('^') && version.includes('.0.0')) {
                // Very basic heuristic - packages at x.0.0 might have updates
                outdatedPackages.push(name);
            }
        }
        return outdatedPackages;
    }
    calculateScore(checks) {
        if (checks.length === 0)
            return 0;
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
exports.BuildValidator = BuildValidator;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYnVpbGQtdmFsaWRhdG9yLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiYnVpbGQtdmFsaWRhdG9yLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7OztBQUFBLDJCQUFvQztBQUNwQyxnREFBd0I7QUE0QnhCLE1BQWEsY0FBYztJQUd6QixZQUFZLE1BQTZCO1FBQ3ZDLElBQUksQ0FBQyxNQUFNLEdBQUcsTUFBTSxDQUFDO0lBQ3ZCLENBQUM7SUFFRCxLQUFLLENBQUMsYUFBYSxDQUFDLE1BQW1CO1FBQ3JDLE1BQU0sTUFBTSxHQUFzQixFQUFFLENBQUM7UUFFckMsNEJBQTRCO1FBQzVCLE1BQU0sQ0FBQyxJQUFJLENBQUM7WUFDVixJQUFJLEVBQUUsZUFBZTtZQUNyQixNQUFNLEVBQUUsTUFBTSxDQUFDLE9BQU87WUFDdEIsT0FBTyxFQUFFLE1BQU0sQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLDhCQUE4QixDQUFDLENBQUMsQ0FBQyxjQUFjO1lBQ3pFLFFBQVEsRUFBRSxNQUFNLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLE9BQU87WUFDM0MsVUFBVSxFQUFFLE1BQU0sQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxDQUFDLENBQUMsK0NBQStDO1NBQ3pGLENBQUMsQ0FBQztRQUVILGlCQUFpQjtRQUNqQixJQUFJLE1BQU0sQ0FBQyxNQUFNLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQzdCLE1BQU0sQ0FBQyxJQUFJLENBQUMsR0FBRyxJQUFJLENBQUMsYUFBYSxDQUFDLE1BQU0sQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDO1FBQ3BELENBQUM7UUFFRCxtQkFBbUI7UUFDbkIsSUFBSSxNQUFNLENBQUMsUUFBUSxDQUFDLE1BQU0sR0FBRyxDQUFDLEVBQUUsQ0FBQztZQUMvQixNQUFNLENBQUMsSUFBSSxDQUFDLEdBQUcsSUFBSSxDQUFDLGVBQWUsQ0FBQyxNQUFNLENBQUMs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Q0FBQyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsVUFBVSxHQUFHLFFBQVEsQ0FBQyxHQUFHLEdBQUcsQ0FBQyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUM7SUFDdEUsQ0FBQztDQUNGO0FBaGFELHdDQWdhQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IHByb21pc2VzIGFzIGZzIH0gZnJvbSAnZnMnO1xuaW1wb3J0IHBhdGggZnJvbSAncGF0aCc7XG5pbXBvcnQgeyBCdWlsZFJlc3VsdCB9IGZyb20gJy4vYnVpbGQtbWFuYWdlcic7XG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvblJlc3VsdCB7XG4gIGlzVmFsaWQ6IGJvb2xlYW47XG4gIGZ1bmN0aW9uTmFtZTogc3RyaW5nO1xuICBjaGVja3M6IFZhbGlkYXRpb25DaGVja1tdO1xuICBzY29yZTogbnVtYmVyO1xuICB0aW1lc3RhbXA6IERhdGU7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvbkNoZWNrIHtcbiAgbmFtZTogc3RyaW5nO1xuICBwYXNzZWQ6IGJvb2xlYW47XG4gIG1lc3NhZ2U6IHN0cmluZztcbiAgc2V2ZXJpdHk6ICdlcnJvcicgfCAnd2FybmluZycgfCAnaW5mbyc7XG4gIHN1Z2dlc3Rpb24/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQnVpbGRWYWxpZGF0aW9uQ29uZmlnIHtcbiAgcm9vdERpcjogc3RyaW5nO1xuICBlbmFibGVQZXJmb3JtYW5jZUNoZWNrczogYm9vbGVhbjtcbiAgZW5hYmxlU2l6ZUNoZWNrczogYm9vbGVhbjtcbiAgZW5hYmxlRGVwZW5kZW5jeUNoZWNrczogYm9vbGVhbjtcbiAgbWF4QnVpbGRUaW1lOiBudW1iZXI7XG4gIG1heEJ1bmRsZVNpemU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGNsYXNzIEJ1aWxkVmFsaWRhdG9yIHtcbiAgcHJpdmF0ZSBjb25maWc6IEJ1aWxkVmFsaWRhdGlvbkNvbmZpZztcblxuICBjb25zdHJ1Y3Rvcihjb25maWc6IEJ1aWxkVmFsaWRhdGlvbkNvbmZpZykge1xuICAgIHRoaXMuY29uZmlnID0gY29uZmlnO1xuICB9XG5cbiAgYXN5bmMgdmFsaWRhdGVCdWlsZChyZXN1bHQ6IEJ1aWxkUmVzdWx0KTogUHJvbWlzZTxWYWxpZGF0aW9uUmVzdWx0PiB7XG4gICAgY29uc3QgY2hlY2tzOiBWYWxpZGF0aW9uQ2hlY2tbXSA9IFtdO1xuICAgIFxuICAgIC8vIEJhc2ljIGJ1aWxkIHN1Y2Nlc3MgY2hlY2tcbiAgICBjaGVja3MucHVzaCh7XG4gICAgICBuYW1lOiAnQnVpbGQgU3VjY2VzcycsXG4gICAgICBwYXNzZWQ6IHJlc3VsdC5zdWNjZXNzLFxuICAgICAgbWVzc2FnZTogcmVzdWx0LnN1Y2Nlc3MgPyAnQnVpbGQgY29tcGxldGVkIHN1Y2Nlc3NmdWxseScgOiAnQnVpbGQgZmFpbGVkJyxcbiAgICAgIHNldmVyaXR5OiByZXN1bHQuc3VjY2VzcyA/ICdpbmZvJyA6ICdlcnJvcicsXG4gICAgICBzdWdnZXN0aW9uOiByZXN1bHQuc3VjY2VzcyA/IHVuZGVmaW5lZCA6ICdDaGVjayBidWlsZCBlcnJvcnMgYW5kIGZpeCBjb21waWxhdGlvbiBpc3N1ZXMnXG4gICAgfSk7XG5cbiAgICAvLyBFcnJvciBhbmFseXNpc1xuICAgIGlmIChyZXN1bHQuZXJyb3JzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNoZWNrcy5wdXNoKC4uLnRoaXMuYW5hbHl6ZUVycm9ycyhyZXN1bHQuZXJyb3JzKSk7XG4gICAgfVxuXG4gICAgLy8gV2FybmluZyBhbmFseXNpc1xuICAgIGlmIChyZXN1bHQud2FybmluZ3MubGVuZ3RoID4gMCkge1xuICAgICAgY2hlY2tzLnB1c2goLi4udGhpcy5hbmFseXplV2FybmluZ3MocmVzdWx0Lndhcm5pbmdzKSk7XG4gICAgfVxuXG4gICAgLy8gUGVyZm9ybWFuY2UgY2hlY2tzXG4gICAgaWYgKHRoaXMuY29uZmlnLmVuYWJsZVBlcmZvcm1hbmNlQ2hlY2tzKSB7XG4gICAgICBjaGVja3MucHVzaCguLi5hd2FpdCB0aGlzLnBlcmZvcm1hbmNlQ2hlY2tzKHJlc3VsdCkpO1xuICAgIH1cblxuICAgIC8vIFNpemUgY2hlY2tzXG4gICAgaWYgKHRoaXMuY29uZmlnLmVuYWJsZVNpemVDaGVja3MgJiYgcmVzdWx0Lm91dHB1dFBhdGgpIHtcbiAgICAgIGNoZWNrcy5wdXNoKC4uLmF3YWl0IHRoaXMuc2l6ZUNoZWNrcyhyZXN1bHQpKTtcbiAgICB9XG5cbiAgICAvLyBEZXBlbmRlbmN5IGNoZWNrc1xuICAgIGlmICh0aGlzLmNvbmZpZy5lbmFibGVEZXBlbmRlbmN5Q2hlY2tzKSB7XG4gICAgICBjaGVja3MucHVzaCguLi5hd2FpdCB0aGlzLmRlcGVuZGVuY3lDaGVja3MocmVzdWx0KSk7XG4gICAgfVxuXG4gICAgLy8gT3V0cHV0IHZhbGlkYXRpb25cbiAgICBpZiAocmVzdWx0Lm91dHB1dFBhdGgpIHtcbiAgICAgIGNoZWNrcy5wdXNoKC4uLmF3YWl0IHRoaXMub3V0cHV0VmFsaWRhdGlvbihyZXN1bHQpKTtcbiAgICB9XG5cbiAgICAvLyBDYWxjdWxhdGUgb3ZlcmFsbCBzY29yZVxuICAgIGNvbnN0IHNjb3JlID0gdGhpcy5jYWxjdWxhdGVTY29yZShjaGVja3MpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzVmFsaWQ6IHJlc3VsdC5zdWNjZXNzICYmIGNoZWNrcy5maWx0ZXIoYyA9PiBjLnNldmVyaXR5ID09PSAnZXJyb3InKS5sZW5ndGggPT09IDAsXG4gICAgICBmdW5jdGlvbk5hbWU6IHJlc3VsdC5mdW5jdGlvbk5hbWUsXG4gICAgICBjaGVja3MsXG4gICAgICBzY29yZSxcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKVxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIGFuYWx5emVFcnJvcnMoZXJyb3JzOiBzdHJpbmdbXSk6IFZhbGlkYXRpb25DaGVja1tdIHtcbiAgICBjb25zdCBjaGVja3M6IFZhbGlkYXRpb25DaGVja1tdID0gW107XG4gICAgXG4gICAgZm9yIChjb25zdCBlcnJvciBvZiBlcnJvcnMpIHtcbiAgICAgIGNvbnN0IGFuYWx5c2lzID0gdGhpcy5hbmFseXplRXJyb3IoZXJyb3IpO1xuICAgICAgY2hlY2tzLnB1c2goe1xuICAgICAgICBuYW1lOiAnRXJyb3IgQW5hbHlzaXMnLFxuICAgICAgICBwYXNzZWQ6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiBlcnJvcixcbiAgICAgICAgc2V2ZXJpdHk6ICdlcnJvcicsXG4gICAgICAgIHN1Z2dlc3Rpb246IGFuYWx5c2lzLnN1Z2dlc3Rpb25cbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHJldHVybiBjaGVja3M7XG4gIH1cblxuICBwcml2YXRlIGFuYWx5emVFcnJvcihlcnJvcjogc3RyaW5nKTogeyB0eXBlOiBzdHJpbmc7IHN1Z2dlc3Rpb246IHN0cmluZyB9IHtcbiAgICAvLyBUeXBlU2NyaXB0IGNvbXBpbGF0aW9uIGVycm9yc1xuICAgIGlmIChlcnJvci5pbmNsdWRlcygnVFMnKSkge1xuICAgICAgaWYgKGVycm9yLmluY2x1ZGVzKCdUUzIzMDcnKSkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHR5cGU6ICdtb2R1bGVfbm90X2ZvdW5kJyxcbiAgICAgICAgICBzdWdnZXN0aW9uOiAnSW5zdGFsbCBtaXNzaW5nIGRlcGVuZGVuY3kgb3IgY2hlY2sgaW1wb3J0IHBhdGgnXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICBpZiAoZXJyb3IuaW5jbHVkZXMoJ1RTMjMwNCcpKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgdHlwZTogJ3R5cGVfbm90X2ZvdW5kJyxcbiAgICAgICAgICBzdWdnZXN0aW9uOiAnSW5zdGFsbCB0eXBlIGRlZmluaXRpb25zIG9yIGNoZWNrIHR5cGUgaW1wb3J0cydcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIGlmIChlcnJvci5pbmNsdWRlcygnVFMyMzIyJykpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICB0eXBlOiAndHlwZV9taXNtYXRjaCcsXG4gICAgICAgICAgc3VnZ2VzdGlvbjogJ0ZpeCB0eXBlIGFzc2lnbm1lbnQgb3IgYWRkIHR5cGUgYXNzZXJ0aW9uJ1xuICAgICAgICB9O1xuICAgICAgfVxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdHlwZTogJ3R5cGVzY3JpcHRfZXJyb3InLFxuICAgICAgICBzdWdnZXN0aW9uOiAnRml4IFR5cGVTY3JpcHQgY29tcGlsYXRpb24gZXJyb3InXG4gICAgICB9O1xuICAgIH1cblxuICAgIC8vIFdlYnBhY2sgZXJyb3JzXG4gICAgaWYgKGVycm9yLmluY2x1ZGVzKCd3ZWJwYWNrJykpIHtcbiAgICAgIGlmIChlcnJvci5pbmNsdWRlcygnTW9kdWxlIG5vdCBmb3VuZCcpKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgdHlwZTogJ3dlYnBhY2tfbW9kdWxlX25vdF9mb3VuZCcsXG4gICAgICAgICAgc3VnZ2VzdGlvbjogJ0NoZWNrIG1vZHVsZSBwYXRoIGFuZCBlbnN1cmUgZGVwZW5kZW5jeSBpcyBpbnN0YWxsZWQnXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICByZXR1cm4ge1xuICAgICAgICB0eXBlOiAnd2VicGFja19lcnJvcicsXG4gICAgICAgIHN1Z2dlc3Rpb246ICdDaGVjayB3ZWJwYWNrIGNvbmZpZ3VyYXRpb24gYW5kIGRlcGVuZGVuY2llcydcbiAgICAgIH07XG4gICAgfVxuXG4gICAgLy8gTlBNL05vZGUgZXJyb3JzXG4gICAgaWYgKGVycm9yLmluY2x1ZGVzKCducG0nKSB8fCBlcnJvci5pbmNsdWRlcygnbm9kZScpKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICB0eXBlOiAnbnBtX2Vycm9yJyxcbiAgICAgICAgc3VnZ2VzdGlvbjogJ0NoZWNrIHBhY2thZ2UuanNvbiBhbmQgcnVuIG5wbSBpbnN0YWxsJ1xuICAgICAgfTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgdHlwZTogJ3Vua25vd25fZXJyb3InLFxuICAgICAgc3VnZ2VzdGlvbjogJ1JldmlldyBlcnJvciBtZXNzYWdlIGFuZCBjaGVjayBidWlsZCBjb25maWd1cmF0aW9uJ1xuICAgIH07XG4gIH1cblxuICBwcml2YXRlIGFuYWx5emVXYXJuaW5ncyh3YXJuaW5nczogc3RyaW5nW10pOiBWYWxpZGF0aW9uQ2hlY2tbXSB7XG4gICAgY29uc3QgY2hlY2tzOiBWYWxpZGF0aW9uQ2hlY2tbXSA9IFtdO1xuICAgIFxuICAgIGZvciAoY29uc3Qgd2FybmluZyBvZiB3YXJuaW5ncykge1xuICAgICAgY2hlY2tzLnB1c2goe1xuICAgICAgICBuYW1lOiAnV2FybmluZyBBbmFseXNpcycsXG4gICAgICAgIHBhc3NlZDogdHJ1ZSxcbiAgICAgICAgbWVzc2FnZTogd2FybmluZyxcbiAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJyxcbiAgICAgICAgc3VnZ2VzdGlvbjogdGhpcy5nZXRXYXJuaW5nU3VnZ2VzdGlvbih3YXJuaW5nKVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGNoZWNrcztcbiAgfVxuXG4gIHByaXZhdGUgZ2V0V2FybmluZ1N1Z2dlc3Rpb24od2FybmluZzogc3RyaW5nKTogc3RyaW5nIHtcbiAgICBpZiAod2FybmluZy5pbmNsdWRlcygnZGVwcmVjYXRlZCcpKSB7XG4gICAgICByZXR1cm4gJ1VwZGF0ZSB0byBuZXdlciB2ZXJzaW9uIG9mIHRoZSBkZXByZWNhdGVkIHBhY2thZ2UnO1xuICAgIH1cbiAgICBpZiAod2FybmluZy5pbmNsdWRlcygndW51c2VkJykpIHtcbiAgICAgIHJldHVybiAnUmVtb3ZlIHVudXNlZCBpbXBvcnRzIG9yIHZhcmlhYmxlcyc7XG4gICAgfVxuICAgIGlmICh3YXJuaW5nLmluY2x1ZGVzKCdzaXplJykpIHtcbiAgICAgIHJldHVybiAnQ29uc2lkZXIgY29kZSBzcGxpdHRpbmcgb3IgcmVtb3ZpbmcgdW51c2VkIGRlcGVuZGVuY2llcyc7XG4gICAgfVxuICAgIHJldHVybiAnUmV2aWV3IHdhcm5pbmcgYW5kIGNvbnNpZGVyIGZpeGluZyBpZiBhcHBsaWNhYmxlJztcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcGVyZm9ybWFuY2VDaGVja3MocmVzdWx0OiBCdWlsZFJlc3VsdCk6IFByb21pc2U8VmFsaWRhdGlvbkNoZWNrW10+IHtcbiAgICBjb25zdCBjaGVja3M6IFZhbGlkYXRpb25DaGVja1tdID0gW107XG4gICAgXG4gICAgLy8gQnVpbGQgdGltZSBjaGVja1xuICAgIGNvbnN0IGJ1aWxkVGltZUNoZWNrOiBWYWxpZGF0aW9uQ2hlY2sgPSB7XG4gICAgICBuYW1lOiAnQnVpbGQgVGltZScsXG4gICAgICBwYXNzZWQ6IHJlc3VsdC5idWlsZFRpbWUgPD0gdGhpcy5jb25maWcubWF4QnVpbGRUaW1lLFxuICAgICAgbWVzc2FnZTogYEJ1aWxkIGNvbXBsZXRlZCBpbiAke3Jlc3VsdC5idWlsZFRpbWV9bXNgLFxuICAgICAgc2V2ZXJpdHk6IHJlc3VsdC5idWlsZFRpbWUgPD0gdGhpcy5jb25maWcubWF4QnVpbGRUaW1lID8gJ2luZm8nIDogJ3dhcm5pbmcnLFxuICAgICAgc3VnZ2VzdGlvbjogcmVzdWx0LmJ1aWxkVGltZSA+IHRoaXMuY29uZmlnLm1heEJ1aWxkVGltZSBcbiAgICAgICAgPyAnQ29uc2lkZXIgb3B0aW1pemluZyBidWlsZCBjb25maWd1cmF0aW9uIG9yIHJlZHVjaW5nIGRlcGVuZGVuY2llcydcbiAgICAgICAgOiB1bmRlZmluZWRcbiAgICB9O1xuICAgIGNoZWNrcy5wdXNoKGJ1aWxkVGltZUNoZWNrKTtcblxuICAgIHJldHVybiBjaGVja3M7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIHNpemVDaGVja3MocmVzdWx0OiBCdWlsZFJlc3VsdCk6IFByb21pc2U8VmFsaWRhdGlvbkNoZWNrW10+IHtcbiAgICBjb25zdCBjaGVja3M6IFZhbGlkYXRpb25DaGVja1tdID0gW107XG4gICAgXG4gICAgaWYgKCFyZXN1bHQub3V0cHV0UGF0aCkge1xuICAgICAgcmV0dXJuIGNoZWNrcztcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgYnVuZGxlU2l6ZSA9IGF3YWl0IHRoaXMuZ2V0QnVuZGxlU2l6ZShyZXN1bHQub3V0cHV0UGF0aCk7XG4gICAgICBcbiAgICAgIGNvbnN0IHNpemVDaGVjazogVmFsaWRhdGlvbkNoZWNrID0ge1xuICAgICAgICBuYW1lOiAnQnVuZGxlIFNpemUnLFxuICAgICAgICBwYXNzZWQ6IGJ1bmRsZVNpemUgPD0gdGhpcy5jb25maWcubWF4QnVuZGxlU2l6ZSxcbiAgICAgICAgbWVzc2FnZTogYEJ1bmRsZSBzaXplOiAke3RoaXMuZm9ybWF0Qnl0ZXMoYnVuZGxlU2l6ZSl9YCxcbiAgICAgICAgc2V2ZXJpdHk6IGJ1bmRsZVNpemUgPD0gdGhpcy5jb25maWcubWF4QnVuZGxlU2l6ZSA/ICdpbmZvJyA6ICd3YXJuaW5nJyxcbiAgICAgICAgc3VnZ2VzdGlvbjogYnVuZGxlU2l6ZSA+IHRoaXMuY29uZmlnLm1heEJ1bmRsZVNpemVcbiAgICAgICAgICA/ICdDb25zaWRlciByZW1vdmluZyB1bnVzZWQgZGVwZW5kZW5jaWVzIG9yIGltcGxlbWVudGluZyBjb2RlIHNwbGl0dGluZydcbiAgICAgICAgICA6IHVuZGVmaW5lZFxuICAgICAgfTtcbiAgICAgIGNoZWNrcy5wdXNoKHNpemVDaGVjayk7XG5cbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY2hlY2tzLnB1c2goe1xuICAgICAgICBuYW1lOiAnQnVuZGxlIFNpemUnLFxuICAgICAgICBwYXNzZWQ6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnQ291bGQgbm90IGRldGVybWluZSBidW5kbGUgc2l6ZScsXG4gICAgICAgIHNldmVyaXR5OiAnd2FybmluZycsXG4gICAgICAgIHN1Z2dlc3Rpb246ICdDaGVjayBpZiBidWlsZCBvdXRwdXQgZXhpc3RzIGFuZCBpcyBhY2Nlc3NpYmxlJ1xuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGNoZWNrcztcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZGVwZW5kZW5jeUNoZWNrcyhyZXN1bHQ6IEJ1aWxkUmVzdWx0KTogUHJvbWlzZTxWYWxpZGF0aW9uQ2hlY2tbXT4ge1xuICAgIGNvbnN0IGNoZWNrczogVmFsaWRhdGlvbkNoZWNrW10gPSBbXTtcbiAgICBcbiAgICB0cnkge1xuICAgICAgY29uc3QgZnVuY3Rpb25QYXRoID0gcGF0aC5kaXJuYW1lKHJlc3VsdC5vdXRwdXRQYXRoIHx8ICcnKTtcbiAgICAgIGNvbnN0IHBhY2thZ2VKc29uUGF0aCA9IHBhdGguam9pbihmdW5jdGlvblBhdGgsICcuLicsICdwYWNrYWdlLmpzb24nKTtcbiAgICAgIFxuICAgICAgY29uc3QgcGFja2FnZUpzb24gPSBKU09OLnBhcnNlKGF3YWl0IGZzLnJlYWRGaWxlKHBhY2thZ2VKc29uUGF0aCwgJ3V0Zi04JykpO1xuICAgICAgXG4gICAgICAvLyBDaGVjayBmb3Igc2VjdXJpdHkgdnVsbmVyYWJpbGl0aWVzIChiYXNpYyBjaGVjaylcbiAgICAgIGNvbnN0IHZ1bG5lcmFibGVQYWNrYWdlcyA9IGF3YWl0IHRoaXMuY2hlY2tWdWxuZXJhYmxlUGFja2FnZXMocGFja2FnZUpzb24pO1xuICAgICAgaWYgKHZ1bG5lcmFibGVQYWNrYWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNoZWNrcy5wdXNoKHtcbiAgICAgICAgICBuYW1lOiAnU2VjdXJpdHkgQ2hlY2snLFxuICAgICAgICAgIHBhc3NlZDogZmFsc2UsXG4gICAgICAgICAgbWVzc2FnZTogYEZvdW5kICR7dnVsbmVyYWJsZVBhY2thZ2VzLmxlbmd0aH0gcG90ZW50aWFsbHkgdnVsbmVyYWJsZSBwYWNrYWdlc2AsXG4gICAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJyxcbiAgICAgICAgICBzdWdnZXN0aW9uOiAnUnVuIG5wbSBhdWRpdCBhbmQgdXBkYXRlIHZ1bG5lcmFibGUgcGFja2FnZXMnXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY2hlY2tzLnB1c2goe1xuICAgICAgICAgIG5hbWU6ICdTZWN1cml0eSBDaGVjaycsXG4gICAgICAgICAgcGFzc2VkOiB0cnVlLFxuICAgICAgICAgIG1lc3NhZ2U6ICdObyBrbm93biB2dWxuZXJhYmxlIHBhY2thZ2VzIGRldGVjdGVkJyxcbiAgICAgICAgICBzZXZlcml0eTogJ2luZm8nXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3Igb3V0ZGF0ZWQgcGFja2FnZXNcbiAgICAgIGNvbnN0IG91dGRhdGVkUGFja2FnZXMgPSBhd2FpdCB0aGlzLmNoZWNrT3V0ZGF0ZWRQYWNrYWdlcyhwYWNrYWdlSnNvbik7XG4gICAgICBpZiAob3V0ZGF0ZWRQYWNrYWdlcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNoZWNrcy5wdXNoKHtcbiAgICAgICAgICBuYW1lOiAnRGVwZW5kZW5jeSBVcGRhdGVzJyxcbiAgICAgICAgICBwYXNzZWQ6IHRydWUsXG4gICAgICAgICAgbWVzc2FnZTogYCR7b3V0ZGF0ZWRQYWNrYWdlcy5sZW5ndGh9IHBhY2thZ2VzIG1heSBoYXZlIHVwZGF0ZXMgYXZhaWxhYmxlYCxcbiAgICAgICAgICBzZXZlcml0eTogJ2luZm8nLFxuICAgICAgICAgIHN1Z2dlc3Rpb246ICdDb25zaWRlciB1cGRhdGluZyBwYWNrYWdlcyB0byBsYXRlc3QgdmVyc2lvbnMnXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNoZWNrcy5wdXNoKHtcbiAgICAgICAgbmFtZTogJ0RlcGVuZGVuY3kgQ2hlY2snLFxuICAgICAgICBwYXNzZWQ6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnQ291bGQgbm90IGFuYWx5emUgZGVwZW5kZW5jaWVzJyxcbiAgICAgICAgc2V2ZXJpdHk6ICd3YXJuaW5nJyxcbiAgICAgICAgc3VnZ2VzdGlvbjogJ0Vuc3VyZSBwYWNrYWdlLmpzb24gZXhpc3RzIGFuZCBpcyB2YWxpZCdcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHJldHVybiBjaGVja3M7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIG91dHB1dFZhbGlkYXRpb24ocmVzdWx0OiBCdWlsZFJlc3VsdCk6IFByb21pc2U8VmFsaWRhdGlvbkNoZWNrW10+IHtcbiAgICBjb25zdCBjaGVja3M6IFZhbGlkYXRpb25DaGVja1tdID0gW107XG4gICAgXG4gICAgaWYgKCFyZXN1bHQub3V0cHV0UGF0aCkge1xuICAgICAgcmV0dXJuIGNoZWNrcztcbiAgICB9XG5cbiAgICB0cnkge1xuICAgICAgLy8gQ2hlY2sgaWYgb3V0cHV0IGRpcmVjdG9yeSBleGlzdHNcbiAgICAgIGNvbnN0IG91dHB1dEV4aXN0cyA9IGF3YWl0IHRoaXMucGF0aEV4aXN0cyhyZXN1bHQub3V0cHV0UGF0aCk7XG4gICAgICBjaGVja3MucHVzaCh7XG4gICAgICAgIG5hbWU6ICdPdXRwdXQgRGlyZWN0b3J5JyxcbiAgICAgICAgcGFzc2VkOiBvdXRwdXRFeGlzdHMsXG4gICAgICAgIG1lc3NhZ2U6IG91dHB1dEV4aXN0cyA/ICdPdXRwdXQgZGlyZWN0b3J5IGNyZWF0ZWQnIDogJ091dHB1dCBkaXJlY3RvcnkgbWlzc2luZycsXG4gICAgICAgIHNldmVyaXR5OiBvdXRwdXRFeGlzdHMgPyAnaW5mbycgOiAnZXJyb3InLFxuICAgICAgICBzdWdnZXN0aW9uOiBvdXRwdXRFeGlzdHMgPyB1bmRlZmluZWQgOiAnQ2hlY2sgYnVpbGQgY29uZmlndXJhdGlvbiBhbmQgcGVybWlzc2lvbnMnXG4gICAgICB9KTtcblxuICAgICAgaWYgKG91dHB1dEV4aXN0cykge1xuICAgICAgICAvLyBDaGVjayBmb3IgbWFpbiBoYW5kbGVyIGZpbGVcbiAgICAgICAgY29uc3QgaGFuZGxlclBhdGggPSBwYXRoLmpvaW4ocmVzdWx0Lm91dHB1dFBhdGgsICdoYW5kbGVyLmpzJyk7XG4gICAgICAgIGNvbnN0IGhhbmRsZXJFeGlzdHMgPSBhd2FpdCB0aGlzLnBhdGhFeGlzdHMoaGFuZGxlclBhdGgpO1xuICAgICAgICBjaGVja3MucHVzaCh7XG4gICAgICAgICAgbmFtZTogJ0hhbmRsZXIgRmlsZScsXG4gICAgICAgICAgcGFzc2VkOiBoYW5kbGVyRXhpc3RzLFxuICAgICAgICAgIG1lc3NhZ2U6IGhhbmRsZXJFeGlzdHMgPyAnSGFuZGxlciBmaWxlIGdlbmVyYXRlZCcgOiAnSGFuZGxlciBmaWxlIG1pc3NpbmcnLFxuICAgICAgICAgIHNldmVyaXR5OiBoYW5kbGVyRXhpc3RzID8gJ2luZm8nIDogJ2Vycm9yJyxcbiAgICAgICAgICBzdWdnZXN0aW9uOiBoYW5kbGVyRXhpc3RzID8gdW5kZWZpbmVkIDogJ0NoZWNrIHdlYnBhY2sgY29uZmlndXJhdGlvbiBhbmQgZW50cnkgcG9pbnQnXG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENoZWNrIGZvciBzb3VyY2UgbWFwcyAoaWYgZW5hYmxlZClcbiAgICAgICAgY29uc3Qgc291cmNlTWFwUGF0aCA9IHBhdGguam9pbihyZXN1bHQub3V0cHV0UGF0aCwgJ2hhbmRsZXIuanMubWFwJyk7XG4gICAgICAgIGNvbnN0IHNvdXJjZU1hcEV4aXN0cyA9IGF3YWl0IHRoaXMucGF0aEV4aXN0cyhzb3VyY2VNYXBQYXRoKTtcbiAgICAgICAgaWYgKHNvdXJjZU1hcEV4aXN0cykge1xuICAgICAgICAgIGNoZWNrcy5wdXNoKHtcbiAgICAgICAgICAgIG5hbWU6ICdTb3VyY2UgTWFwcycsXG4gICAgICAgICAgICBwYXNzZWQ6IHRydWUsXG4gICAgICAgICAgICBtZXNzYWdlOiAnU291cmNlIG1hcHMgZ2VuZXJhdGVkJyxcbiAgICAgICAgICAgIHNldmVyaXR5OiAnaW5mbydcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNoZWNrcy5wdXNoKHtcbiAgICAgICAgbmFtZTogJ091dHB1dCBWYWxpZGF0aW9uJyxcbiAgICAgICAgcGFzc2VkOiBmYWxzZSxcbiAgICAgICAgbWVzc2FnZTogJ0NvdWxkIG5vdCB2YWxpZGF0ZSBidWlsZCBvdXRwdXQnLFxuICAgICAgICBzZXZlcml0eTogJ2Vycm9yJyxcbiAgICAgICAgc3VnZ2VzdGlvbjogJ0NoZWNrIGJ1aWxkIHByb2Nlc3MgYW5kIGZpbGUgcGVybWlzc2lvbnMnXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gY2hlY2tzO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBnZXRCdW5kbGVTaXplKG91dHB1dFBhdGg6IHN0cmluZyk6IFByb21pc2U8bnVtYmVyPiB7XG4gICAgY29uc3QgaGFuZGxlclBhdGggPSBwYXRoLmpvaW4ob3V0cHV0UGF0aCwgJ2hhbmRsZXIuanMnKTtcbiAgICBjb25zdCBzdGF0cyA9IGF3YWl0IGZzLnN0YXQoaGFuZGxlclBhdGgpO1xuICAgIHJldHVybiBzdGF0cy5zaXplO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBwYXRoRXhpc3RzKGZpbGVQYXRoOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgZnMuYWNjZXNzKGZpbGVQYXRoKTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH0gY2F0Y2gge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZm9ybWF0Qnl0ZXMoYnl0ZXM6IG51bWJlcik6IHN0cmluZyB7XG4gICAgaWYgKGJ5dGVzID09PSAwKSByZXR1cm4gJzAgQnl0ZXMnO1xuICAgIGNvbnN0IGsgPSAxMDI0O1xuICAgIGNvbnN0IHNpemVzID0gWydCeXRlcycsICdLQicsICdNQicsICdHQiddO1xuICAgIGNvbnN0IGkgPSBNYXRoLmZsb29yKE1hdGgubG9nKGJ5dGVzKSAvIE1hdGgubG9nKGspKTtcbiAgICByZXR1cm4gcGFyc2VGbG9hdCgoYnl0ZXMgLyBNYXRoLnBvdyhrLCBpKSkudG9GaXhlZCgyKSkgKyAnICcgKyBzaXplc1tpXTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgY2hlY2tWdWxuZXJhYmxlUGFja2FnZXMocGFja2FnZUpzb246IGFueSk6IFByb21pc2U8c3RyaW5nW10+IHtcbiAgICAvLyBCYXNpYyBjaGVjayBmb3Iga25vd24gdnVsbmVyYWJsZSBwYWNrYWdlc1xuICAgIC8vIEluIGEgcmVhbCBpbXBsZW1lbnRhdGlvbiwgdGhpcyB3b3VsZCBpbnRlZ3JhdGUgd2l0aCBucG0gYXVkaXQgb3Igc2VjdXJpdHkgZGF0YWJhc2VzXG4gICAgY29uc3QgdnVsbmVyYWJsZVBhY2thZ2VzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IGRlcGVuZGVuY2llcyA9IHsgLi4ucGFja2FnZUpzb24uZGVwZW5kZW5jaWVzLCAuLi5wYWNrYWdlSnNvbi5kZXZEZXBlbmRlbmNpZXMgfTtcbiAgICBcbiAgICAvLyBFeGFtcGxlIGNoZWNrcyBmb3IgY29tbW9ubHkgdnVsbmVyYWJsZSBwYWNrYWdlc1xuICAgIGNvbnN0IGtub3duVnVsbmVyYWJsZSA9IFtcbiAgICAgICdsb2Rhc2hANC4xNy4xNScsIC8vIEV4YW1wbGUgLSB3b3VsZCBuZWVkIHJlYWwgdnVsbmVyYWJpbGl0eSBkYXRhYmFzZVxuICAgICAgJ21vbWVudEAyLjI0LjAnICAgLy8gRXhhbXBsZVxuICAgIF07XG5cbiAgICBmb3IgKGNvbnN0IFtuYW1lLCB2ZXJzaW9uXSBvZiBPYmplY3QuZW50cmllcyhkZXBlbmRlbmNpZXMpKSB7XG4gICAgICBjb25zdCBwYWNrYWdlU3BlYyA9IGAke25hbWV9QCR7dmVyc2lvbn1gO1xuICAgICAgaWYgKGtub3duVnVsbmVyYWJsZS5zb21lKHZ1bG4gPT4gcGFja2FnZVNwZWMuaW5jbHVkZXModnVsbikpKSB7XG4gICAgICAgIHZ1bG5lcmFibGVQYWNrYWdlcy5wdXNoKG5hbWUpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB2dWxuZXJhYmxlUGFja2FnZXM7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGNoZWNrT3V0ZGF0ZWRQYWNrYWdlcyhwYWNrYWdlSnNvbjogYW55KTogUHJvbWlzZTxzdHJpbmdbXT4ge1xuICAgIC8vIEJhc2ljIGNoZWNrIGZvciBwb3RlbnRpYWxseSBvdXRkYXRlZCBwYWNrYWdlc1xuICAgIC8vIEluIGEgcmVhbCBpbXBsZW1lbnRhdGlvbiwgdGhpcyB3b3VsZCBjaGVjayBhZ2FpbnN0IG5wbSByZWdpc3RyeVxuICAgIGNvbnN0IG91dGRhdGVkUGFja2FnZXM6IHN0cmluZ1tdID0gW107XG4gICAgY29uc3QgZGVwZW5kZW5jaWVzID0geyAuLi5wYWNrYWdlSnNvbi5kZXBlbmRlbmNpZXMsIC4uLnBhY2thZ2VKc29uLmRldkRlcGVuZGVuY2llcyB9O1xuICAgIFxuICAgIGZvciAoY29uc3QgW25hbWUsIHZlcnNpb25dIG9mIE9iamVjdC5lbnRyaWVzKGRlcGVuZGVuY2llcykpIHtcbiAgICAgIGlmICh0eXBlb2YgdmVyc2lvbiA9PT0gJ3N0cmluZycgJiYgdmVyc2lvbi5zdGFydHNXaXRoKCdeJykgJiYgdmVyc2lvbi5pbmNsdWRlcygnLjAuMCcpKSB7XG4gICAgICAgIC8vIFZlcnkgYmFzaWMgaGV1cmlzdGljIC0gcGFja2FnZXMgYXQgeC4wLjAgbWlnaHQgaGF2ZSB1cGRhdGVzXG4gICAgICAgIG91dGRhdGVkUGFja2FnZXMucHVzaChuYW1lKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gb3V0ZGF0ZWRQYWNrYWdlcztcbiAgfVxuXG4gIHByaXZhdGUgY2FsY3VsYXRlU2NvcmUoY2hlY2tzOiBWYWxpZGF0aW9uQ2hlY2tbXSk6IG51bWJlciB7XG4gICAgaWYgKGNoZWNrcy5sZW5ndGggPT09IDApIHJldHVybiAwO1xuICAgIFxuICAgIGxldCB0b3RhbFNjb3JlID0gMDtcbiAgICBsZXQgbWF4U2NvcmUgPSAwO1xuICAgIFxuICAgIGZvciAoY29uc3QgY2hlY2sgb2YgY2hlY2tzKSB7XG4gICAgICBsZXQgd2VpZ2h0ID0gMTtcbiAgICAgIGxldCBwb2ludHMgPSAwO1xuICAgICAgXG4gICAgICAvLyBXZWlnaHQgYnkgc2V2ZXJpdHlcbiAgICAgIHN3aXRjaCAoY2hlY2suc2V2ZXJpdHkpIHtcbiAgICAgICAgY2FzZSAnZXJyb3InOlxuICAgICAgICAgIHdlaWdodCA9IDM7XG4gICAgICAgICAgcG9pbnRzID0gY2hlY2sucGFzc2VkID8gMyA6IDA7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgJ3dhcm5pbmcnOlxuICAgICAgICAgIHdlaWdodCA9IDI7XG4gICAgICAgICAgcG9pbnRzID0gY2hlY2sucGFzc2VkID8gMiA6IDE7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIGNhc2UgJ2luZm8nOlxuICAgICAgICAgIHdlaWdodCA9IDE7XG4gICAgICAgICAgcG9pbnRzID0gY2hlY2sucGFzc2VkID8gMSA6IDA7XG4gICAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgICBcbiAgICAgIHRvdGFsU2NvcmUgKz0gcG9pbnRzO1xuICAgICAgbWF4U2NvcmUgKz0gd2VpZ2h0O1xuICAgIH1cbiAgICBcbiAgICByZXR1cm4gbWF4U2NvcmUgPiAwID8gTWF0aC5yb3VuZCgodG90YWxTY29yZSAvIG1heFNjb3JlKSAqIDEwMCkgOiAwO1xuICB9XG59Il19