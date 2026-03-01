#!/usr/bin/env ts-node
"use strict";
/**
 * Debug and Troubleshooting Utilities
 * Provides comprehensive debugging tools for local development environment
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
exports.DebugUtils = void 0;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const axios_1 = __importDefault(require("axios"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('debug-utils');
class DebugUtils {
    constructor() {
        this.config = config_manager_1.configManager.loadConfig();
    }
    /**
     * Generate comprehensive debug report
     */
    async generateDebugReport(options = {}) {
        logger.info('Generating debug report');
        const report = {
            timestamp: new Date(),
            systemInfo: await this.getSystemInfo(),
            serviceHealth: await this.checkAllServices(),
            portStatus: await this.checkPorts(),
            configuration: options.includeConfig !== false ? this.config : {},
            logs: options.includeLogs !== false ? await this.collectLogs() : {},
            recommendations: []
        };
        // Generate recommendations based on findings
        report.recommendations = this.generateRecommendations(report);
        if (options.verbose) {
            console.log('📋 Debug Report Generated');
            console.log(`   Timestamp: ${report.timestamp.toISOString()}`);
            console.log(`   Services checked: ${report.serviceHealth.length}`);
            console.log(`   Ports checked: ${report.portStatus.length}`);
            console.log(`   Recommendations: ${report.recommendations.length}`);
        }
        return report;
    }
    /**
     * Get system information
     */
    async getSystemInfo() {
        var _a, _b;
        const cpus = os.cpus();
        const memory = {
            total: os.totalmem(),
            free: os.freemem(),
            used: os.totalmem() - os.freemem()
        };
        const systemInfo = {
            platform: os.platform(),
            arch: os.arch(),
            nodeVersion: process.version,
            npmVersion: await this.getCommandVersion('npm', ['--version']),
            memory,
            cpu: {
                model: ((_a = cpus[0]) === null || _a === void 0 ? void 0 : _a.model) || 'Unknown',
                cores: cpus.length,
                speed: ((_b = cpus[0]) === null || _b === void 0 ? void 0 : _b.speed) || 0
            }
        };
        // Check optional tools
        systemInfo.dockerVersion = await this.getCommandVersion('docker', ['--version']);
        systemInfo.dockerComposeVersion = await this.getCommandVersion('docker-compose', ['--version']);
        systemInfo.samVersion = await this.getCommandVersion('sam', ['--version']);
        return systemInfo;
    }
    /**
     * Check health of all services
     */
    async checkAllServices() {
        const services = [
            {
                name: 'DynamoDB Local',
                url: `http://localhost:${this.config.server.dynamodbPort}/`
            },
            {
                name: 'DynamoDB Admin',
                url: 'http://localhost:8001/'
            },
            {
                name: 'API Proxy',
                url: `http://localhost:${this.config.server.proxyPort}/health`
            },
            {
                name: 'SAM Local',
                url: `http://localhost:${this.config.server.samPort}/ping`
            },
            {
                name: 'API Explorer',
                url: `http://localhost:${this.config.server.apiExplorerPort}/`
            }
        ];
        const healthChecks = services.map(service => this.checkServiceHealth(service));
        return Promise.all(healthChecks);
    }
    /**
     * Check individual service health
     */
    async checkServiceHealth(service) {
        const startTime = Date.now();
        try {
            const response = await axios_1.default.get(service.url, {
                timeout: 5000,
                validateStatus: () => true // Accept any status code
            });
            const responseTime = Date.now() - startTime;
            const isHealthy = response.status >= 200 && response.status < 400;
            return {
                name: service.name,
                status: isHealthy ? 'healthy' : 'unhealthy',
                url: service.url,
                responseTime,
                details: {
                    statusCode: response.status,
                    headers: response.headers,
                    dataSize: JSON.stringify(response.data).length
                }
            };
        }
        catch (error) {
            const responseTime = Date.now() - startTime;
            return {
                name: service.name,
                status: 'unhealthy',
                url: service.url,
                responseTime,
                error: error.message,
                details: {
                    code: error.code,
                    errno: error.errno,
                    syscall: error.syscall
                }
            };
        }
    }
    /**
     * Check port status
     */
    async checkPorts() {
        const ports = [
            this.config.server.proxyPort,
            this.config.server.samPort,
            this.config.server.dynamodbPort,
            this.config.server.apiExplorerPort,
            8001 // DynamoDB Admin
        ];
        const portChecks = ports.map(port => this.checkPort(port));
        return Promise.all(portChecks);
    }
    /**
     * Check individual port
     */
    async checkPort(port) {
        try {
            // Use lsof to check port usage on Unix-like systems
            const result = await this.executeCommand('lsof', [`-i:${port}`, '-t'], { ignoreErrors: true });
            if (result.success && result.output.trim()) {
                const pid = parseInt(result.output.trim().split('\n')[0]);
                // Get process info
                const processResult = await this.executeCommand('ps', ['-p', pid.toString(), '-o', 'comm='], { ignoreErrors: true });
                const processName = processResult.success ? processResult.output.trim() : 'Unknown';
                return {
                    port,
                    status: 'open',
                    process: processName,
                    pid
                };
            }
            else {
                return {
                    port,
                    status: 'closed'
                };
            }
        }
        catch (error) {
            return {
                port,
                status: 'unknown',
                error: error.message
            };
        }
    }
    /**
     * Collect logs from various sources
     */
    async collectLogs() {
        const logs = {};
        try {
            // Application logs
            const logsDir = path.join(__dirname, '../../logs');
            if (fs.existsSync(logsDir)) {
                const logFiles = fs.readdirSync(logsDir).filter(file => file.endsWith('.log'));
                for (const logFile of logFiles) {
                    const serviceName = path.basename(logFile, '.log');
                    const logPath = path.join(logsDir, logFile);
                    const logContent = fs.readFileSync(logPath, 'utf8');
                    logs[serviceName] = logContent.split('\n').slice(-50); // Last 50 lines
                }
            }
            // Docker Compose logs
            const dockerResult = await this.executeCommand('docker-compose', [
                '-f', 'docker-compose.local.yml', 'logs', '--tail=50'
            ], {
                cwd: path.join(__dirname, '../..'),
                ignoreErrors: true
            });
            if (dockerResult.success) {
                logs['docker-compose'] = dockerResult.output.split('\n');
            }
        }
        catch (error) {
            logger.warn('Failed to collect some logs', {}, error);
        }
        return logs;
    }
    /**
     * Generate recommendations based on debug findings
     */
    generateRecommendations(report) {
        const recommendations = [];
        // Check for unhealthy services
        const unhealthyServices = report.serviceHealth.filter(s => s.status === 'unhealthy');
        if (unhealthyServices.length > 0) {
            recommendations.push(`${unhealthyServices.length} service(s) are unhealthy: ${unhealthyServices.map(s => s.name).join(', ')}`);
            recommendations.push('Try restarting the local development environment: npm run dev:restart');
        }
        // Check for port conflicts
        const openPorts = report.portStatus.filter(p => p.status === 'open');
        const expectedPorts = [
            this.config.server.proxyPort,
            this.config.server.samPort,
            this.config.server.dynamodbPort,
            this.config.server.apiExplorerPort
        ];
        const missingPorts = expectedPorts.filter(port => !openPorts.some(p => p.port === port));
        if (missingPorts.length > 0) {
            recommendations.push(`Expected ports not open: ${missingPorts.join(', ')}`);
            recommendations.push('Check if services are running: npm run dev:status');
        }
        // Check system resources
        const memoryUsagePercent = (report.systemInfo.memory.used / report.systemInfo.memory.total) * 100;
        if (memoryUsagePercent > 90) {
            recommendations.push('High memory usage detected (>90%). Consider closing other applications.');
        }
        // Check for missing tools
        if (!report.systemInfo.dockerVersion) {
            recommendations.push('Docker is not installed. Install Docker to use containerized services.');
        }
        if (!report.systemInfo.dockerComposeVersion) {
            recommendations.push('Docker Compose is not installed. Install Docker Compose for service orchestration.');
        }
        if (!report.systemInfo.samVersion) {
            recommendations.push('AWS SAM CLI is not installed. Install SAM CLI for Lambda local development.');
        }
        // Check for slow response times
        const slowServices = report.serviceHealth.filter(s => s.responseTime && s.responseTime > 5000);
        if (slowServices.length > 0) {
            recommendations.push(`Slow response times detected for: ${slowServices.map(s => s.name).join(', ')}`);
            recommendations.push('Consider restarting slow services or checking system resources.');
        }
        return recommendations;
    }
    /**
     * Display debug report in console
     */
    displayReport(report, options = {}) {
        console.log('\n🔍 Debug Report');
        console.log('═'.repeat(50));
        console.log(`Generated: ${report.timestamp.toISOString()}\n`);
        // System Information
        if (options.includeSystemInfo !== false) {
            console.log('💻 System Information');
            console.log(`   Platform: ${report.systemInfo.platform} (${report.systemInfo.arch})`);
            console.log(`   Node.js: ${report.systemInfo.nodeVersion}`);
            console.log(`   npm: ${report.systemInfo.npmVersion || 'Not found'}`);
            console.log(`   Docker: ${report.systemInfo.dockerVersion || 'Not found'}`);
            console.log(`   Docker Compose: ${report.systemInfo.dockerComposeVersion || 'Not found'}`);
            console.log(`   AWS SAM: ${report.systemInfo.samVersion || 'Not found'}`);
            console.log(`   Memory: ${this.formatBytes(report.systemInfo.memory.used)}/${this.formatBytes(report.systemInfo.memory.total)} (${Math.round((report.systemInfo.memory.used / report.systemInfo.memory.total) * 100)}%)`);
            console.log(`   CPU: ${report.systemInfo.cpu.model} (${report.systemInfo.cpu.cores} cores)\n`);
        }
        // Service Health
        console.log('🏥 Service Health');
        report.serviceHealth.forEach(service => {
            const statusIcon = service.status === 'healthy' ? '✅' : service.status === 'unhealthy' ? '❌' : '❓';
            const responseTime = service.responseTime ? ` (${service.responseTime}ms)` : '';
            console.log(`   ${statusIcon} ${service.name}${responseTime}`);
            if (service.error && options.verbose) {
                console.log(`      Error: ${service.error}`);
            }
        });
        console.log();
        // Port Status
        console.log('🔌 Port Status');
        report.portStatus.forEach(port => {
            const statusIcon = port.status === 'open' ? '✅' : port.status === 'closed' ? '❌' : '❓';
            const processInfo = port.process ? ` (${port.process}, PID: ${port.pid})` : '';
            console.log(`   ${statusIcon} Port ${port.port}${processInfo}`);
        });
        console.log();
        // Recommendations
        if (report.recommendations.length > 0) {
            console.log('💡 Recommendations');
            report.recommendations.forEach(rec => {
                console.log(`   • ${rec}`);
            });
            console.log();
        }
        // Configuration (if verbose)
        if (options.verbose && options.includeConfig !== false) {
            console.log('⚙️  Configuration');
            console.log(JSON.stringify(report.configuration, null, 2));
            console.log();
        }
    }
    /**
     * Save debug report to file
     */
    async saveReport(report, filename) {
        const reportsDir = path.join(__dirname, '../../debug-reports');
        if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
        }
        const timestamp = report.timestamp.toISOString().replace(/[:.]/g, '-');
        const reportFilename = filename || `debug-report-${timestamp}.json`;
        const reportPath = path.join(reportsDir, reportFilename);
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        return reportPath;
    }
    async getCommandVersion(command, args) {
        try {
            const result = await this.executeCommand(command, args, { timeout: 5000 });
            return result.success ? result.output.trim() : undefined;
        }
        catch (error) {
            return undefined;
        }
    }
    async executeCommand(command, args, options = {}) {
        return new Promise((resolve) => {
            var _a, _b;
            const process = (0, child_process_1.spawn)(command, args, {
                cwd: options.cwd || process.cwd(),
                stdio: 'pipe'
            });
            let stdout = '';
            let stderr = '';
            (_a = process.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
                stdout += data.toString();
            });
            (_b = process.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
                stderr += data.toString();
            });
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
            if (options.timeout) {
                setTimeout(() => {
                    process.kill('SIGKILL');
                    resolve({
                        success: false,
                        output: stdout,
                        error: 'Command timeout'
                    });
                }, options.timeout);
            }
        });
    }
    formatBytes(bytes) {
        if (bytes === 0)
            return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
}
exports.DebugUtils = DebugUtils;
// CLI interface
async function main() {
    var _a, _b;
    const args = process.argv.slice(2);
    if (args.includes('--help') || args.includes('-h')) {
        displayHelp();
        return;
    }
    const debugUtils = new DebugUtils();
    const action = args[0] || 'report';
    const options = {
        verbose: args.includes('--verbose') || args.includes('-v'),
        output: ((_a = args.find(arg => arg.startsWith('--output='))) === null || _a === void 0 ? void 0 : _a.split('=')[1]) || 'console',
        includeSystemInfo: !args.includes('--no-system'),
        includeLogs: !args.includes('--no-logs'),
        includeConfig: !args.includes('--no-config')
    };
    try {
        switch (action) {
            case 'report':
                const report = await debugUtils.generateDebugReport(options);
                if (options.output === 'file') {
                    const filename = (_b = args.find(arg => arg.startsWith('--file='))) === null || _b === void 0 ? void 0 : _b.split('=')[1];
                    const savedPath = await debugUtils.saveReport(report, filename);
                    console.log(`📄 Debug report saved to: ${savedPath}`);
                }
                else if (options.output === 'json') {
                    console.log(JSON.stringify(report, null, 2));
                }
                else {
                    debugUtils.displayReport(report, options);
                }
                break;
            default:
                console.error(`Unknown action: ${action}`);
                displayHelp();
                process.exit(1);
        }
    }
    catch (error) {
        console.error(`❌ Error: ${error.message}`);
        if (options.verbose) {
            console.error(error.stack);
        }
        process.exit(1);
    }
}
function displayHelp() {
    console.log(`
🔍 Debug and Troubleshooting Utilities

Usage: npm run dev:debug [action] [options]

Actions:
  report                     Generate comprehensive debug report (default)

Options:
  --verbose, -v              Enable verbose output
  --output=<format>          Output format: console, file, json (default: console)
  --file=<filename>          Custom filename for file output
  --no-system               Exclude system information
  --no-logs                 Exclude log collection
  --no-config               Exclude configuration details
  --help, -h                Show this help message

Examples:
  npm run dev:debug                        # Generate and display report
  npm run dev:debug --verbose              # Generate detailed report
  npm run dev:debug --output=file          # Save report to file
  npm run dev:debug --output=json          # Output as JSON
  npm run dev:debug --file=my-report.json  # Save with custom filename

The debug report includes:
  • System information (OS, Node.js, Docker, etc.)
  • Service health status
  • Port usage information
  • Configuration details
  • Recent logs
  • Troubleshooting recommendations

Environment Variables:
  DEBUG_REPORTS_DIR          Custom directory for debug reports
  LOG_LEVEL                  Set logging level for debug utilities
`);
}
if (require.main === module) {
    main().catch((error) => {
        console.error('❌ Fatal error:', error.message);
        process.exit(1);
    });
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGVidWctdXRpbHMuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJkZWJ1Zy11dGlscy50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOztBQUVBOzs7R0FHRzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBRUgsaURBQXNDO0FBQ3RDLHVDQUF5QjtBQUN6QiwyQ0FBNkI7QUFDN0IsdUNBQXlCO0FBQ3pCLGtEQUEwQjtBQUMxQixxREFBaUQ7QUFDakQsZ0RBQW1EO0FBRW5ELE1BQU0sTUFBTSxHQUFHLElBQUEscUJBQVksRUFBQyxhQUFhLENBQUMsQ0FBQztBQXdEM0MsTUFBYSxVQUFVO0lBR3JCO1FBRlEsV0FBTSxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7SUFFN0IsQ0FBQztJQUVoQjs7T0FFRztJQUNILEtBQUssQ0FBQyxtQkFBbUIsQ0FBQyxVQUFpQyxFQUFFO1FBQzNELE1BQU0sQ0FBQyxJQUFJLENBQUMseUJBQXlCLENBQUMsQ0FBQztRQUV2QyxNQUFNLE1BQU0sR0FBZ0I7WUFDMUIsU0FBUyxFQUFFLElBQUksSUFBSSxFQUFFO1lBQ3JCLFVBQVUsRUFBRSxNQUFNLElBQUksQ0FBQyxhQUFhLEVBQUU7WUFDdEMsYUFBYSxFQUFFLE1BQU0sSUFBSSxDQUFDLGdCQUFnQixFQUFFO1lBQzVDLFVBQVUsRUFBRSxNQUFNLElBQUksQ0FBQyxVQUFVLEVBQUU7WUFDbkMsYUFBYSxFQUFFLE9BQU8sQ0FBQyxhQUFhLEtBQUssS0FBSyxDQUFDLENBQUMsQ0FBQyxJQUFJLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFO1lBQ2pFLElBQUksRUFBRSxPQUFPLENBQUMsV0FBVyxLQUFLLEtBQUssQ0FBQyxDQUFDLENBQUMsTUFBTSxJQUFJLENBQUMsV0FBVyxFQUFFLENBQUMsQ0FBQyxDQUFDLEVBQUU7WUFDbkUsZUFBZSxFQUFFLEVBQUU7U0FDcEIsQ0FBQztRQUVGLDZDQUE2QztRQUM3QyxNQUFNLENBQUMsZUFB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Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0NBbUNiLENBQUMsQ0FBQztBQUNILENBQUM7QUFFRCxJQUFJLE9BQU8sQ0FBQyxJQUFJLEtBQUssTUFBTSxFQUFFLENBQUM7SUFDNUIsSUFBSSxFQUFFLENBQUMsS0FBSyxDQUFDLENBQUMsS0FBSyxFQUFFLEVBQUU7UUFDckIsT0FBTyxDQUFDLEtBQUssQ0FBQyxnQkFBZ0IsRUFBRSxLQUFLLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDL0MsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNsQixDQUFDLENBQUMsQ0FBQztBQUNMLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyIjIS91c3IvYmluL2VudiB0cy1ub2RlXG5cbi8qKlxuICogRGVidWcgYW5kIFRyb3VibGVzaG9vdGluZyBVdGlsaXRpZXNcbiAqIFByb3ZpZGVzIGNvbXByZWhlbnNpdmUgZGVidWdnaW5nIHRvb2xzIGZvciBsb2NhbCBkZXZlbG9wbWVudCBlbnZpcm9ubWVudFxuICovXG5cbmltcG9ydCB7IHNwYXduIH0gZnJvbSAnY2hpbGRfcHJvY2Vzcyc7XG5pbXBvcnQgKiBhcyBmcyBmcm9tICdmcyc7XG5pbXBvcnQgKiBhcyBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0ICogYXMgb3MgZnJvbSAnb3MnO1xuaW1wb3J0IGF4aW9zIGZyb20gJ2F4aW9zJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ2RlYnVnLXV0aWxzJyk7XG5cbmludGVyZmFjZSBEZWJ1Z09wdGlvbnMge1xuICB2ZXJib3NlOiBib29sZWFuO1xuICBvdXRwdXQ6ICdjb25zb2xlJyB8ICdmaWxlJyB8ICdqc29uJztcbiAgaW5jbHVkZVN5c3RlbUluZm86IGJvb2xlYW47XG4gIGluY2x1ZGVMb2dzOiBib29sZWFuO1xuICBpbmNsdWRlQ29uZmlnOiBib29sZWFuO1xufVxuXG5pbnRlcmZhY2UgU3lzdGVtSW5mbyB7XG4gIHBsYXRmb3JtOiBzdHJpbmc7XG4gIGFyY2g6IHN0cmluZztcbiAgbm9kZVZlcnNpb246IHN0cmluZztcbiAgbnBtVmVyc2lvbjogc3RyaW5nO1xuICBkb2NrZXJWZXJzaW9uPzogc3RyaW5nO1xuICBkb2NrZXJDb21wb3NlVmVyc2lvbj86IHN0cmluZztcbiAgc2FtVmVyc2lvbj86IHN0cmluZztcbiAgbWVtb3J5OiB7XG4gICAgdG90YWw6IG51bWJlcjtcbiAgICBmcmVlOiBudW1iZXI7XG4gICAgdXNlZDogbnVtYmVyO1xuICB9O1xuICBjcHU6IHtcbiAgICBtb2RlbDogc3RyaW5nO1xuICAgIGNvcmVzOiBudW1iZXI7XG4gICAgc3BlZWQ6IG51bWJlcjtcbiAgfTtcbn1cblxuaW50ZXJmYWNlIFNlcnZpY2VIZWFsdGgge1xuICBuYW1lOiBzdHJpbmc7XG4gIHN0YXR1czogJ2hlYWx0aHknIHwgJ3VuaGVhbHRoeScgfCAndW5rbm93bic7XG4gIHVybDogc3RyaW5nO1xuICByZXNwb25zZVRpbWU/OiBudW1iZXI7XG4gIGVycm9yPzogc3RyaW5nO1xuICBkZXRhaWxzPzogYW55O1xufVxuXG5pbnRlcmZhY2UgUG9ydEluZm8ge1xuICBwb3J0OiBudW1iZXI7XG4gIHN0YXR1czogJ29wZW4nIHwgJ2Nsb3NlZCcgfCAndW5rbm93bic7XG4gIHByb2Nlc3M/OiBzdHJpbmc7XG4gIHBpZD86IG51bWJlcjtcbn1cblxuaW50ZXJmYWNlIERlYnVnUmVwb3J0IHtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICBzeXN0ZW1JbmZvOiBTeXN0ZW1JbmZvO1xuICBzZXJ2aWNlSGVhbHRoOiBTZXJ2aWNlSGVhbHRoW107XG4gIHBvcnRTdGF0dXM6IFBvcnRJbmZvW107XG4gIGNvbmZpZ3VyYXRpb246IGFueTtcbiAgbG9nczogeyBbc2VydmljZTogc3RyaW5nXTogc3RyaW5nW10gfTtcbiAgcmVjb21tZW5kYXRpb25zOiBzdHJpbmdbXTtcbn1cblxuZXhwb3J0IGNsYXNzIERlYnVnVXRpbHMge1xuICBwcml2YXRlIGNvbmZpZyA9IGNvbmZpZ01hbmFnZXIubG9hZENvbmZpZygpO1xuXG4gIGNvbnN0cnVjdG9yKCkge31cblxuICAvKipcbiAgICogR2VuZXJhdGUgY29tcHJlaGVuc2l2ZSBkZWJ1ZyByZXBvcnRcbiAgICovXG4gIGFzeW5jIGdlbmVyYXRlRGVidWdSZXBvcnQob3B0aW9uczogUGFydGlhbDxEZWJ1Z09wdGlvbnM+ID0ge30pOiBQcm9taXNlPERlYnVnUmVwb3J0PiB7XG4gICAgbG9nZ2VyLmluZm8oJ0dlbmVyYXRpbmcgZGVidWcgcmVwb3J0Jyk7XG5cbiAgICBjb25zdCByZXBvcnQ6IERlYnVnUmVwb3J0ID0ge1xuICAgICAgdGltZXN0YW1wOiBuZXcgRGF0ZSgpLFxuICAgICAgc3lzdGVtSW5mbzogYXdhaXQgdGhpcy5nZXRTeXN0ZW1JbmZvKCksXG4gICAgICBzZXJ2aWNlSGVhbHRoOiBhd2FpdCB0aGlzLmNoZWNrQWxsU2VydmljZXMoKSxcbiAgICAgIHBvcnRTdGF0dXM6IGF3YWl0IHRoaXMuY2hlY2tQb3J0cygpLFxuICAgICAgY29uZmlndXJhdGlvbjogb3B0aW9ucy5pbmNsdWRlQ29uZmlnICE9PSBmYWxzZSA/IHRoaXMuY29uZmlnIDoge30sXG4gICAgICBsb2dzOiBvcHRpb25zLmluY2x1ZGVMb2dzICE9PSBmYWxzZSA/IGF3YWl0IHRoaXMuY29sbGVjdExvZ3MoKSA6IHt9LFxuICAgICAgcmVjb21tZW5kYXRpb25zOiBbXVxuICAgIH07XG5cbiAgICAvLyBHZW5lcmF0ZSByZWNvbW1lbmRhdGlvbnMgYmFzZWQgb24gZmluZGluZ3NcbiAgICByZXBvcnQucmVjb21tZW5kYXRpb25zID0gdGhpcy5nZW5lcmF0ZVJlY29tbWVuZGF0aW9ucyhyZXBvcnQpO1xuXG4gICAgaWYgKG9wdGlvbnMudmVyYm9zZSkge1xuICAgICAgY29uc29sZS5sb2coJ/Cfk4sgRGVidWcgUmVwb3J0IEdlbmVyYXRlZCcpO1xuICAgICAgY29uc29sZS5sb2coYCAgIFRpbWVzdGFtcDogJHtyZXBvcnQudGltZXN0YW1wLnRvSVNPU3RyaW5nKCl9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgU2VydmljZXMgY2hlY2tlZDogJHtyZXBvcnQuc2VydmljZUhlYWx0aC5sZW5ndGh9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgUG9ydHMgY2hlY2tlZDogJHtyZXBvcnQucG9ydFN0YXR1cy5sZW5ndGh9YCk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgUmVjb21tZW5kYXRpb25zOiAke3JlcG9ydC5yZWNvbW1lbmRhdGlvbnMubGVuZ3RofWApO1xuICAgIH1cblxuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHN5c3RlbSBpbmZvcm1hdGlvblxuICAgKi9cbiAgYXN5bmMgZ2V0U3lzdGVtSW5mbygpOiBQcm9taXNlPFN5c3RlbUluZm8+IHtcbiAgICBjb25zdCBjcHVzID0gb3MuY3B1cygpO1xuICAgIGNvbnN0IG1lbW9yeSA9IHtcbiAgICAgIHRvdGFsOiBvcy50b3RhbG1lbSgpLFxuICAgICAgZnJlZTogb3MuZnJlZW1lbSgpLFxuICAgICAgdXNlZDogb3MudG90YWxtZW0oKSAtIG9zLmZyZWVtZW0oKVxuICAgIH07XG5cbiAgICBjb25zdCBzeXN0ZW1JbmZvOiBTeXN0ZW1JbmZvID0ge1xuICAgICAgcGxhdGZvcm06IG9zLnBsYXRmb3JtKCksXG4gICAgICBhcmNoOiBvcy5hcmNoKCksXG4gICAgICBub2RlVmVyc2lvbjogcHJvY2Vzcy52ZXJzaW9uLFxuICAgICAgbnBtVmVyc2lvbjogYXdhaXQgdGhpcy5nZXRDb21tYW5kVmVyc2lvbignbnBtJywgWyctLXZlcnNpb24nXSksXG4gICAgICBtZW1vcnksXG4gICAgICBjcHU6IHtcbiAgICAgICAgbW9kZWw6IGNwdXNbMF0/Lm1vZGVsIHx8ICdVbmtub3duJyxcbiAgICAgICAgY29yZXM6IGNwdXMubGVuZ3RoLFxuICAgICAgICBzcGVlZDogY3B1c1swXT8uc3BlZWQgfHwgMFxuICAgICAgfVxuICAgIH07XG5cbiAgICAvLyBDaGVjayBvcHRpb25hbCB0b29sc1xuICAgIHN5c3RlbUluZm8uZG9ja2VyVmVyc2lvbiA9IGF3YWl0IHRoaXMuZ2V0Q29tbWFuZFZlcnNpb24oJ2RvY2tlcicsIFsnLS12ZXJzaW9uJ10pO1xuICAgIHN5c3RlbUluZm8uZG9ja2VyQ29tcG9zZVZlcnNpb24gPSBhd2FpdCB0aGlzLmdldENvbW1hbmRWZXJzaW9uKCdkb2NrZXItY29tcG9zZScsIFsnLS12ZXJzaW9uJ10pO1xuICAgIHN5c3RlbUluZm8uc2FtVmVyc2lvbiA9IGF3YWl0IHRoaXMuZ2V0Q29tbWFuZFZlcnNpb24oJ3NhbScsIFsnLS12ZXJzaW9uJ10pO1xuXG4gICAgcmV0dXJuIHN5c3RlbUluZm87XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaGVhbHRoIG9mIGFsbCBzZXJ2aWNlc1xuICAgKi9cbiAgYXN5bmMgY2hlY2tBbGxTZXJ2aWNlcygpOiBQcm9taXNlPFNlcnZpY2VIZWFsdGhbXT4ge1xuICAgIGNvbnN0IHNlcnZpY2VzID0gW1xuICAgICAge1xuICAgICAgICBuYW1lOiAnRHluYW1vREIgTG9jYWwnLFxuICAgICAgICB1cmw6IGBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLmR5bmFtb2RiUG9ydH0vYFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ0R5bmFtb0RCIEFkbWluJyxcbiAgICAgICAgdXJsOiAnaHR0cDovL2xvY2FsaG9zdDo4MDAxLydcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdBUEkgUHJveHknLFxuICAgICAgICB1cmw6IGBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLnByb3h5UG9ydH0vaGVhbHRoYFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ1NBTSBMb2NhbCcsXG4gICAgICAgIHVybDogYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5zZXJ2ZXIuc2FtUG9ydH0vcGluZ2BcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdBUEkgRXhwbG9yZXInLFxuICAgICAgICB1cmw6IGBodHRwOi8vbG9jYWxob3N0OiR7dGhpcy5jb25maWcuc2VydmVyLmFwaUV4cGxvcmVyUG9ydH0vYFxuICAgICAgfVxuICAgIF07XG5cbiAgICBjb25zdCBoZWFsdGhDaGVja3MgPSBzZXJ2aWNlcy5tYXAoc2VydmljZSA9PiB0aGlzLmNoZWNrU2VydmljZUhlYWx0aChzZXJ2aWNlKSk7XG4gICAgcmV0dXJuIFByb21pc2UuYWxsKGhlYWx0aENoZWNrcyk7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaW5kaXZpZHVhbCBzZXJ2aWNlIGhlYWx0aFxuICAgKi9cbiAgYXN5bmMgY2hlY2tTZXJ2aWNlSGVhbHRoKHNlcnZpY2U6IHsgbmFtZTogc3RyaW5nOyB1cmw6IHN0cmluZyB9KTogUHJvbWlzZTxTZXJ2aWNlSGVhbHRoPiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBcbiAgICB0cnkge1xuICAgICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBheGlvcy5nZXQoc2VydmljZS51cmwsIHtcbiAgICAgICAgdGltZW91dDogNTAwMCxcbiAgICAgICAgdmFsaWRhdGVTdGF0dXM6ICgpID0+IHRydWUgLy8gQWNjZXB0IGFueSBzdGF0dXMgY29kZVxuICAgICAgfSk7XG5cbiAgICAgIGNvbnN0IHJlc3BvbnNlVGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBjb25zdCBpc0hlYWx0aHkgPSByZXNwb25zZS5zdGF0dXMgPj0gMjAwICYmIHJlc3BvbnNlLnN0YXR1cyA8IDQwMDtcblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgbmFtZTogc2VydmljZS5uYW1lLFxuICAgICAgICBzdGF0dXM6IGlzSGVhbHRoeSA/ICdoZWFsdGh5JyA6ICd1bmhlYWx0aHknLFxuICAgICAgICB1cmw6IHNlcnZpY2UudXJsLFxuICAgICAgICByZXNwb25zZVRpbWUsXG4gICAgICAgIGRldGFpbHM6IHtcbiAgICAgICAgICBzdGF0dXNDb2RlOiByZXNwb25zZS5zdGF0dXMsXG4gICAgICAgICAgaGVhZGVyczogcmVzcG9uc2UuaGVhZGVycyxcbiAgICAgICAgICBkYXRhU2l6ZTogSlNPTi5zdHJpbmdpZnkocmVzcG9uc2UuZGF0YSkubGVuZ3RoXG4gICAgICAgIH1cbiAgICAgIH07XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICBjb25zdCByZXNwb25zZVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgXG4gICAgICByZXR1cm4ge1xuICAgICAgICBuYW1lOiBzZXJ2aWNlLm5hbWUsXG4gICAgICAgIHN0YXR1czogJ3VuaGVhbHRoeScsXG4gICAgICAgIHVybDogc2VydmljZS51cmwsXG4gICAgICAgIHJlc3BvbnNlVGltZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2UsXG4gICAgICAgIGRldGFpbHM6IHtcbiAgICAgICAgICBjb2RlOiBlcnJvci5jb2RlLFxuICAgICAgICAgIGVycm5vOiBlcnJvci5lcnJubyxcbiAgICAgICAgICBzeXNjYWxsOiBlcnJvci5zeXNjYWxsXG4gICAgICAgIH1cbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIHBvcnQgc3RhdHVzXG4gICAqL1xuICBhc3luYyBjaGVja1BvcnRzKCk6IFByb21pc2U8UG9ydEluZm9bXT4ge1xuICAgIGNvbnN0IHBvcnRzID0gW1xuICAgICAgdGhpcy5jb25maWcuc2VydmVyLnByb3h5UG9ydCxcbiAgICAgIHRoaXMuY29uZmlnLnNlcnZlci5zYW1Qb3J0LFxuICAgICAgdGhpcy5jb25maWcuc2VydmVyLmR5bmFtb2RiUG9ydCxcbiAgICAgIHRoaXMuY29uZmlnLnNlcnZlci5hcGlFeHBsb3JlclBvcnQsXG4gICAgICA4MDAxIC8vIER5bmFtb0RCIEFkbWluXG4gICAgXTtcblxuICAgIGNvbnN0IHBvcnRDaGVja3MgPSBwb3J0cy5tYXAocG9ydCA9PiB0aGlzLmNoZWNrUG9ydChwb3J0KSk7XG4gICAgcmV0dXJuIFByb21pc2UuYWxsKHBvcnRDaGVja3MpO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGluZGl2aWR1YWwgcG9ydFxuICAgKi9cbiAgYXN5bmMgY2hlY2tQb3J0KHBvcnQ6IG51bWJlcik6IFByb21pc2U8UG9ydEluZm8+IHtcbiAgICB0cnkge1xuICAgICAgLy8gVXNlIGxzb2YgdG8gY2hlY2sgcG9ydCB1c2FnZSBvbiBVbml4LWxpa2Ugc3lzdGVtc1xuICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgdGhpcy5leGVjdXRlQ29tbWFuZCgnbHNvZicsIFtgLWk6JHtwb3J0fWAsICctdCddLCB7IGlnbm9yZUVycm9yczogdHJ1ZSB9KTtcbiAgICAgIFxuICAgICAgaWYgKHJlc3VsdC5zdWNjZXNzICYmIHJlc3VsdC5vdXRwdXQudHJpbSgpKSB7XG4gICAgICAgIGNvbnN0IHBpZCA9IHBhcnNlSW50KHJlc3VsdC5vdXRwdXQudHJpbSgpLnNwbGl0KCdcXG4nKVswXSk7XG4gICAgICAgIFxuICAgICAgICAvLyBHZXQgcHJvY2VzcyBpbmZvXG4gICAgICAgIGNvbnN0IHByb2Nlc3NSZXN1bHQgPSBhd2FpdCB0aGlzLmV4ZWN1dGVDb21tYW5kKCdwcycsIFsnLXAnLCBwaWQudG9TdHJpbmcoKSwgJy1vJywgJ2NvbW09J10sIHsgaWdub3JlRXJyb3JzOiB0cnVlIH0pO1xuICAgICAgICBjb25zdCBwcm9jZXNzTmFtZSA9IHByb2Nlc3NSZXN1bHQuc3VjY2VzcyA/IHByb2Nlc3NSZXN1bHQub3V0cHV0LnRyaW0oKSA6ICdVbmtub3duJztcblxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHBvcnQsXG4gICAgICAgICAgc3RhdHVzOiAnb3BlbicsXG4gICAgICAgICAgcHJvY2VzczogcHJvY2Vzc05hbWUsXG4gICAgICAgICAgcGlkXG4gICAgICAgIH07XG4gICAgICB9IGVsc2Uge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHBvcnQsXG4gICAgICAgICAgc3RhdHVzOiAnY2xvc2VkJ1xuICAgICAgICB9O1xuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHBvcnQsXG4gICAgICAgIHN0YXR1czogJ3Vua25vd24nLFxuICAgICAgICBlcnJvcjogKGVycm9yIGFzIEVycm9yKS5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDb2xsZWN0IGxvZ3MgZnJvbSB2YXJpb3VzIHNvdXJjZXNcbiAgICovXG4gIGFzeW5jIGNvbGxlY3RMb2dzKCk6IFByb21pc2U8eyBbc2VydmljZTogc3RyaW5nXTogc3RyaW5nW10gfT4ge1xuICAgIGNvbnN0IGxvZ3M6IHsgW3NlcnZpY2U6IHN0cmluZ106IHN0cmluZ1tdIH0gPSB7fTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBBcHBsaWNhdGlvbiBsb2dzXG4gICAgICBjb25zdCBsb2dzRGlyID0gcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uL2xvZ3MnKTtcbiAgICAgIGlmIChmcy5leGlzdHNTeW5jKGxvZ3NEaXIpKSB7XG4gICAgICAgIGNvbnN0IGxvZ0ZpbGVzID0gZnMucmVhZGRpclN5bmMobG9nc0RpcikuZmlsdGVyKGZpbGUgPT4gZmlsZS5lbmRzV2l0aCgnLmxvZycpKTtcbiAgICAgICAgXG4gICAgICAgIGZvciAoY29uc3QgbG9nRmlsZSBvZiBsb2dGaWxlcykge1xuICAgICAgICAgIGNvbnN0IHNlcnZpY2VOYW1lID0gcGF0aC5iYXNlbmFtZShsb2dGaWxlLCAnLmxvZycpO1xuICAgICAgICAgIGNvbnN0IGxvZ1BhdGggPSBwYXRoLmpvaW4obG9nc0RpciwgbG9nRmlsZSk7XG4gICAgICAgICAgY29uc3QgbG9nQ29udGVudCA9IGZzLnJlYWRGaWxlU3luYyhsb2dQYXRoLCAndXRmOCcpO1xuICAgICAgICAgIGxvZ3Nbc2VydmljZU5hbWVdID0gbG9nQ29udGVudC5zcGxpdCgnXFxuJykuc2xpY2UoLTUwKTsgLy8gTGFzdCA1MCBsaW5lc1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIERvY2tlciBDb21wb3NlIGxvZ3NcbiAgICAgIGNvbnN0IGRvY2tlclJlc3VsdCA9IGF3YWl0IHRoaXMuZXhlY3V0ZUNvbW1hbmQoJ2RvY2tlci1jb21wb3NlJywgW1xuICAgICAgICAnLWYnLCAnZG9ja2VyLWNvbXBvc2UubG9jYWwueW1sJywgJ2xvZ3MnLCAnLS10YWlsPTUwJ1xuICAgICAgXSwge1xuICAgICAgICBjd2Q6IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLicpLFxuICAgICAgICBpZ25vcmVFcnJvcnM6IHRydWVcbiAgICAgIH0pO1xuXG4gICAgICBpZiAoZG9ja2VyUmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgbG9nc1snZG9ja2VyLWNvbXBvc2UnXSA9IGRvY2tlclJlc3VsdC5vdXRwdXQuc3BsaXQoJ1xcbicpO1xuICAgICAgfVxuXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci53YXJuKCdGYWlsZWQgdG8gY29sbGVjdCBzb21lIGxvZ3MnLCB7fSwgZXJyb3IgYXMgRXJyb3IpO1xuICAgIH1cblxuICAgIHJldHVybiBsb2dzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlIHJlY29tbWVuZGF0aW9ucyBiYXNlZCBvbiBkZWJ1ZyBmaW5kaW5nc1xuICAgKi9cbiAgcHJpdmF0ZSBnZW5lcmF0ZVJlY29tbWVuZGF0aW9ucyhyZXBvcnQ6IERlYnVnUmVwb3J0KTogc3RyaW5nW10ge1xuICAgIGNvbnN0IHJlY29tbWVuZGF0aW9uczogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIENoZWNrIGZvciB1bmhlYWx0aHkgc2VydmljZXNcbiAgICBjb25zdCB1bmhlYWx0aHlTZXJ2aWNlcyA9IHJlcG9ydC5zZXJ2aWNlSGVhbHRoLmZpbHRlcihzID0+IHMuc3RhdHVzID09PSAndW5oZWFsdGh5Jyk7XG4gICAgaWYgKHVuaGVhbHRoeVNlcnZpY2VzLmxlbmd0aCA+IDApIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKGAke3VuaGVhbHRoeVNlcnZpY2VzLmxlbmd0aH0gc2VydmljZShzKSBhcmUgdW5oZWFsdGh5OiAke3VuaGVhbHRoeVNlcnZpY2VzLm1hcChzID0+IHMubmFtZSkuam9pbignLCAnKX1gKTtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdUcnkgcmVzdGFydGluZyB0aGUgbG9jYWwgZGV2ZWxvcG1lbnQgZW52aXJvbm1lbnQ6IG5wbSBydW4gZGV2OnJlc3RhcnQnKTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBmb3IgcG9ydCBjb25mbGljdHNcbiAgICBjb25zdCBvcGVuUG9ydHMgPSByZXBvcnQucG9ydFN0YXR1cy5maWx0ZXIocCA9PiBwLnN0YXR1cyA9PT0gJ29wZW4nKTtcbiAgICBjb25zdCBleHBlY3RlZFBvcnRzID0gW1xuICAgICAgdGhpcy5jb25maWcuc2VydmVyLnByb3h5UG9ydCxcbiAgICAgIHRoaXMuY29uZmlnLnNlcnZlci5zYW1Qb3J0LFxuICAgICAgdGhpcy5jb25maWcuc2VydmVyLmR5bmFtb2RiUG9ydCxcbiAgICAgIHRoaXMuY29uZmlnLnNlcnZlci5hcGlFeHBsb3JlclBvcnRcbiAgICBdO1xuXG4gICAgY29uc3QgbWlzc2luZ1BvcnRzID0gZXhwZWN0ZWRQb3J0cy5maWx0ZXIocG9ydCA9PiBcbiAgICAgICFvcGVuUG9ydHMuc29tZShwID0+IHAucG9ydCA9PT0gcG9ydClcbiAgICApO1xuXG4gICAgaWYgKG1pc3NpbmdQb3J0cy5sZW5ndGggPiAwKSB7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaChgRXhwZWN0ZWQgcG9ydHMgbm90IG9wZW46ICR7bWlzc2luZ1BvcnRzLmpvaW4oJywgJyl9YCk7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgnQ2hlY2sgaWYgc2VydmljZXMgYXJlIHJ1bm5pbmc6IG5wbSBydW4gZGV2OnN0YXR1cycpO1xuICAgIH1cblxuICAgIC8vIENoZWNrIHN5c3RlbSByZXNvdXJjZXNcbiAgICBjb25zdCBtZW1vcnlVc2FnZVBlcmNlbnQgPSAocmVwb3J0LnN5c3RlbUluZm8ubWVtb3J5LnVzZWQgLyByZXBvcnQuc3lzdGVtSW5mby5tZW1vcnkudG90YWwpICogMTAwO1xuICAgIGlmIChtZW1vcnlVc2FnZVBlcmNlbnQgPiA5MCkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goJ0hpZ2ggbWVtb3J5IHVzYWdlIGRldGVjdGVkICg+OTAlKS4gQ29uc2lkZXIgY2xvc2luZyBvdGhlciBhcHBsaWNhdGlvbnMuJyk7XG4gICAgfVxuXG4gICAgLy8gQ2hlY2sgZm9yIG1pc3NpbmcgdG9vbHNcbiAgICBpZiAoIXJlcG9ydC5zeXN0ZW1JbmZvLmRvY2tlclZlcnNpb24pIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdEb2NrZXIgaXMgbm90IGluc3RhbGxlZC4gSW5zdGFsbCBEb2NrZXIgdG8gdXNlIGNvbnRhaW5lcml6ZWQgc2VydmljZXMuJyk7XG4gICAgfVxuXG4gICAgaWYgKCFyZXBvcnQuc3lzdGVtSW5mby5kb2NrZXJDb21wb3NlVmVyc2lvbikge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goJ0RvY2tlciBDb21wb3NlIGlzIG5vdCBpbnN0YWxsZWQuIEluc3RhbGwgRG9ja2VyIENvbXBvc2UgZm9yIHNlcnZpY2Ugb3JjaGVzdHJhdGlvbi4nKTtcbiAgICB9XG5cbiAgICBpZiAoIXJlcG9ydC5zeXN0ZW1JbmZvLnNhbVZlcnNpb24pIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKCdBV1MgU0FNIENMSSBpcyBub3QgaW5zdGFsbGVkLiBJbnN0YWxsIFNBTSBDTEkgZm9yIExhbWJkYSBsb2NhbCBkZXZlbG9wbWVudC4nKTtcbiAgICB9XG5cbiAgICAvLyBDaGVjayBmb3Igc2xvdyByZXNwb25zZSB0aW1lc1xuICAgIGNvbnN0IHNsb3dTZXJ2aWNlcyA9IHJlcG9ydC5zZXJ2aWNlSGVhbHRoLmZpbHRlcihzID0+IFxuICAgICAgcy5yZXNwb25zZVRpbWUgJiYgcy5yZXNwb25zZVRpbWUgPiA1MDAwXG4gICAgKTtcblxuICAgIGlmIChzbG93U2VydmljZXMubGVuZ3RoID4gMCkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goYFNsb3cgcmVzcG9uc2UgdGltZXMgZGV0ZWN0ZWQgZm9yOiAke3Nsb3dTZXJ2aWNlcy5tYXAocyA9PiBzLm5hbWUpLmpvaW4oJywgJyl9YCk7XG4gICAgICByZWNvbW1lbmRhdGlvbnMucHVzaCgnQ29uc2lkZXIgcmVzdGFydGluZyBzbG93IHNlcnZpY2VzIG9yIGNoZWNraW5nIHN5c3RlbSByZXNvdXJjZXMuJyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlY29tbWVuZGF0aW9ucztcbiAgfVxuXG4gIC8qKlxuICAgKiBEaXNwbGF5IGRlYnVnIHJlcG9ydCBpbiBjb25zb2xlXG4gICAqL1xuICBkaXNwbGF5UmVwb3J0KHJlcG9ydDogRGVidWdSZXBvcnQsIG9wdGlvbnM6IFBhcnRpYWw8RGVidWdPcHRpb25zPiA9IHt9KTogdm9pZCB7XG4gICAgY29uc29sZS5sb2coJ1xcbvCflI0gRGVidWcgUmVwb3J0Jyk7XG4gICAgY29uc29sZS5sb2coJ+KVkCcucmVwZWF0KDUwKSk7XG4gICAgY29uc29sZS5sb2coYEdlbmVyYXRlZDogJHtyZXBvcnQudGltZXN0YW1wLnRvSVNPU3RyaW5nKCl9XFxuYCk7XG5cbiAgICAvLyBTeXN0ZW0gSW5mb3JtYXRpb25cbiAgICBpZiAob3B0aW9ucy5pbmNsdWRlU3lzdGVtSW5mbyAhPT0gZmFsc2UpIHtcbiAgICAgIGNvbnNvbGUubG9nKCfwn5K7IFN5c3RlbSBJbmZvcm1hdGlvbicpO1xuICAgICAgY29uc29sZS5sb2coYCAgIFBsYXRmb3JtOiAke3JlcG9ydC5zeXN0ZW1JbmZvLnBsYXRmb3JtfSAoJHtyZXBvcnQuc3lzdGVtSW5mby5hcmNofSlgKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgICBOb2RlLmpzOiAke3JlcG9ydC5zeXN0ZW1JbmZvLm5vZGVWZXJzaW9ufWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIG5wbTogJHtyZXBvcnQuc3lzdGVtSW5mby5ucG1WZXJzaW9uIHx8ICdOb3QgZm91bmQnfWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIERvY2tlcjogJHtyZXBvcnQuc3lzdGVtSW5mby5kb2NrZXJWZXJzaW9uIHx8ICdOb3QgZm91bmQnfWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIERvY2tlciBDb21wb3NlOiAke3JlcG9ydC5zeXN0ZW1JbmZvLmRvY2tlckNvbXBvc2VWZXJzaW9uIHx8ICdOb3QgZm91bmQnfWApO1xuICAgICAgY29uc29sZS5sb2coYCAgIEFXUyBTQU06ICR7cmVwb3J0LnN5c3RlbUluZm8uc2FtVmVyc2lvbiB8fCAnTm90IGZvdW5kJ31gKTtcbiAgICAgIGNvbnNvbGUubG9nKGAgICBNZW1vcnk6ICR7dGhpcy5mb3JtYXRCeXRlcyhyZXBvcnQuc3lzdGVtSW5mby5tZW1vcnkudXNlZCl9LyR7dGhpcy5mb3JtYXRCeXRlcyhyZXBvcnQuc3lzdGVtSW5mby5tZW1vcnkudG90YWwpfSAoJHtNYXRoLnJvdW5kKChyZXBvcnQuc3lzdGVtSW5mby5tZW1vcnkudXNlZCAvIHJlcG9ydC5zeXN0ZW1JbmZvLm1lbW9yeS50b3RhbCkgKiAxMDApfSUpYCk7XG4gICAgICBjb25zb2xlLmxvZyhgICAgQ1BVOiAke3JlcG9ydC5zeXN0ZW1JbmZvLmNwdS5tb2RlbH0gKCR7cmVwb3J0LnN5c3RlbUluZm8uY3B1LmNvcmVzfSBjb3JlcylcXG5gKTtcbiAgICB9XG5cbiAgICAvLyBTZXJ2aWNlIEhlYWx0aFxuICAgIGNvbnNvbGUubG9nKCfwn4+lIFNlcnZpY2UgSGVhbHRoJyk7XG4gICAgcmVwb3J0LnNlcnZpY2VIZWFsdGguZm9yRWFjaChzZXJ2aWNlID0+IHtcbiAgICAgIGNvbnN0IHN0YXR1c0ljb24gPSBzZXJ2aWNlLnN0YXR1cyA9PT0gJ2hlYWx0aHknID8gJ+KchScgOiBzZXJ2aWNlLnN0YXR1cyA9PT0gJ3VuaGVhbHRoeScgPyAn4p2MJyA6ICfinZMnO1xuICAgICAgY29uc3QgcmVzcG9uc2VUaW1lID0gc2VydmljZS5yZXNwb25zZVRpbWUgPyBgICgke3NlcnZpY2UucmVzcG9uc2VUaW1lfW1zKWAgOiAnJztcbiAgICAgIGNvbnNvbGUubG9nKGAgICAke3N0YXR1c0ljb259ICR7c2VydmljZS5uYW1lfSR7cmVzcG9uc2VUaW1lfWApO1xuICAgICAgXG4gICAgICBpZiAoc2VydmljZS5lcnJvciAmJiBvcHRpb25zLnZlcmJvc2UpIHtcbiAgICAgICAgY29uc29sZS5sb2coYCAgICAgIEVycm9yOiAke3NlcnZpY2UuZXJyb3J9YCk7XG4gICAgICB9XG4gICAgfSk7XG4gICAgY29uc29sZS5sb2coKTtcblxuICAgIC8vIFBvcnQgU3RhdHVzXG4gICAgY29uc29sZS5sb2coJ/CflIwgUG9ydCBTdGF0dXMnKTtcbiAgICByZXBvcnQucG9ydFN0YXR1cy5mb3JFYWNoKHBvcnQgPT4ge1xuICAgICAgY29uc3Qgc3RhdHVzSWNvbiA9IHBvcnQuc3RhdHVzID09PSAnb3BlbicgPyAn4pyFJyA6IHBvcnQuc3RhdHVzID09PSAnY2xvc2VkJyA/ICfinYwnIDogJ+Kdkyc7XG4gICAgICBjb25zdCBwcm9jZXNzSW5mbyA9IHBvcnQucHJvY2VzcyA/IGAgKCR7cG9ydC5wcm9jZXNzfSwgUElEOiAke3BvcnQucGlkfSlgIDogJyc7XG4gICAgICBjb25zb2xlLmxvZyhgICAgJHtzdGF0dXNJY29ufSBQb3J0ICR7cG9ydC5wb3J0fSR7cHJvY2Vzc0luZm99YCk7XG4gICAgfSk7XG4gICAgY29uc29sZS5sb2coKTtcblxuICAgIC8vIFJlY29tbWVuZGF0aW9uc1xuICAgIGlmIChyZXBvcnQucmVjb21tZW5kYXRpb25zLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKCfwn5KhIFJlY29tbWVuZGF0aW9ucycpO1xuICAgICAgcmVwb3J0LnJlY29tbWVuZGF0aW9ucy5mb3JFYWNoKHJlYyA9PiB7XG4gICAgICAgIGNvbnNvbGUubG9nKGAgICDigKIgJHtyZWN9YCk7XG4gICAgICB9KTtcbiAgICAgIGNvbnNvbGUubG9nKCk7XG4gICAgfVxuXG4gICAgLy8gQ29uZmlndXJhdGlvbiAoaWYgdmVyYm9zZSlcbiAgICBpZiAob3B0aW9ucy52ZXJib3NlICYmIG9wdGlvbnMuaW5jbHVkZUNvbmZpZyAhPT0gZmFsc2UpIHtcbiAgICAgIGNvbnNvbGUubG9nKCfimpnvuI8gIENvbmZpZ3VyYXRpb24nKTtcbiAgICAgIGNvbnNvbGUubG9nKEpTT04uc3RyaW5naWZ5KHJlcG9ydC5jb25maWd1cmF0aW9uLCBudWxsLCAyKSk7XG4gICAgICBjb25zb2xlLmxvZygpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTYXZlIGRlYnVnIHJlcG9ydCB0byBmaWxlXG4gICAqL1xuICBhc3luYyBzYXZlUmVwb3J0KHJlcG9ydDogRGVidWdSZXBvcnQsIGZpbGVuYW1lPzogc3RyaW5nKTogUHJvbWlzZTxzdHJpbmc+IHtcbiAgICBjb25zdCByZXBvcnRzRGlyID0gcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uL2RlYnVnLXJlcG9ydHMnKTtcbiAgICBpZiAoIWZzLmV4aXN0c1N5bmMocmVwb3J0c0RpcikpIHtcbiAgICAgIGZzLm1rZGlyU3luYyhyZXBvcnRzRGlyLCB7IHJlY3Vyc2l2ZTogdHJ1ZSB9KTtcbiAgICB9XG5cbiAgICBjb25zdCB0aW1lc3RhbXAgPSByZXBvcnQudGltZXN0YW1wLnRvSVNPU3RyaW5nKCkucmVwbGFjZSgvWzouXS9nLCAnLScpO1xuICAgIGNvbnN0IHJlcG9ydEZpbGVuYW1lID0gZmlsZW5hbWUgfHwgYGRlYnVnLXJlcG9ydC0ke3RpbWVzdGFtcH0uanNvbmA7XG4gICAgY29uc3QgcmVwb3J0UGF0aCA9IHBhdGguam9pbihyZXBvcnRzRGlyLCByZXBvcnRGaWxlbmFtZSk7XG5cbiAgICBmcy53cml0ZUZpbGVTeW5jKHJlcG9ydFBhdGgsIEpTT04uc3RyaW5naWZ5KHJlcG9ydCwgbnVsbCwgMikpO1xuXG4gICAgcmV0dXJuIHJlcG9ydFBhdGg7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGdldENvbW1hbmRWZXJzaW9uKGNvbW1hbmQ6IHN0cmluZywgYXJnczogc3RyaW5nW10pOiBQcm9taXNlPHN0cmluZyB8IHVuZGVmaW5lZD4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmV4ZWN1dGVDb21tYW5kKGNvbW1hbmQsIGFyZ3MsIHsgdGltZW91dDogNTAwMCB9KTtcbiAgICAgIHJldHVybiByZXN1bHQuc3VjY2VzcyA/IHJlc3VsdC5vdXRwdXQudHJpbSgpIDogdW5kZWZpbmVkO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgZXhlY3V0ZUNvbW1hbmQoXG4gICAgY29tbWFuZDogc3RyaW5nLFxuICAgIGFyZ3M6IHN0cmluZ1tdLFxuICAgIG9wdGlvbnM6IHtcbiAgICAgIGN3ZD86IHN0cmluZztcbiAgICAgIHRpbWVvdXQ/OiBudW1iZXI7XG4gICAgICBpZ25vcmVFcnJvcnM/OiBib29sZWFuO1xuICAgIH0gPSB7fVxuICApOiBQcm9taXNlPHsgc3VjY2VzczogYm9vbGVhbjsgb3V0cHV0OiBzdHJpbmc7IGVycm9yPzogc3RyaW5nIH0+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHJlc29sdmUpID0+IHtcbiAgICAgIGNvbnN0IHByb2Nlc3MgPSBzcGF3bihjb21tYW5kLCBhcmdzLCB7XG4gICAgICAgIGN3ZDogb3B0aW9ucy5jd2QgfHwgcHJvY2Vzcy5jd2QoKSxcbiAgICAgICAgc3RkaW86ICdwaXBlJ1xuICAgICAgfSk7XG5cbiAgICAgIGxldCBzdGRvdXQgPSAnJztcbiAgICAgIGxldCBzdGRlcnIgPSAnJztcblxuICAgICAgcHJvY2Vzcy5zdGRvdXQ/Lm9uKCdkYXRhJywgKGRhdGE6IEJ1ZmZlcikgPT4ge1xuICAgICAgICBzdGRvdXQgKz0gZGF0YS50b1N0cmluZygpO1xuICAgICAgfSk7XG5cbiAgICAgIHByb2Nlc3Muc3RkZXJyPy5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgICAgc3RkZXJyICs9IGRhdGEudG9TdHJpbmcoKTtcbiAgICAgIH0pO1xuXG4gICAgICBwcm9jZXNzLm9uKCdlcnJvcicsIChlcnJvcikgPT4ge1xuICAgICAgICByZXNvbHZlKHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBvdXRwdXQ6IHN0ZG91dCxcbiAgICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgICB9KTtcbiAgICAgIH0pO1xuXG4gICAgICBwcm9jZXNzLm9uKCdleGl0JywgKGNvZGUpID0+IHtcbiAgICAgICAgY29uc3Qgc3VjY2VzcyA9IGNvZGUgPT09IDAgfHwgb3B0aW9ucy5pZ25vcmVFcnJvcnMgPT09IHRydWU7XG4gICAgICAgIHJlc29sdmUoe1xuICAgICAgICAgIHN1Y2Nlc3MsXG4gICAgICAgICAgb3V0cHV0OiBzdGRvdXQsXG4gICAgICAgICAgZXJyb3I6IHN1Y2Nlc3MgPyB1bmRlZmluZWQgOiBzdGRlcnIgfHwgYFByb2Nlc3MgZXhpdGVkIHdpdGggY29kZSAke2NvZGV9YFxuICAgICAgICB9KTtcbiAgICAgIH0pO1xuXG4gICAgICBpZiAob3B0aW9ucy50aW1lb3V0KSB7XG4gICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgIHByb2Nlc3Mua2lsbCgnU0lHS0lMTCcpO1xuICAgICAgICAgIHJlc29sdmUoe1xuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICBvdXRwdXQ6IHN0ZG91dCxcbiAgICAgICAgICAgIGVycm9yOiAnQ29tbWFuZCB0aW1lb3V0J1xuICAgICAgICAgIH0pO1xuICAgICAgICB9LCBvcHRpb25zLnRpbWVvdXQpO1xuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBmb3JtYXRCeXRlcyhieXRlczogbnVtYmVyKTogc3RyaW5nIHtcbiAgICBpZiAoYnl0ZXMgPT09IDApIHJldHVybiAnMCBCJztcbiAgICBcbiAgICBjb25zdCBrID0gMTAyNDtcbiAgICBjb25zdCBzaXplcyA9IFsnQicsICdLQicsICdNQicsICdHQiddO1xuICAgIGNvbnN0IGkgPSBNYXRoLmZsb29yKE1hdGgubG9nKGJ5dGVzKSAvIE1hdGgubG9nKGspKTtcbiAgICBcbiAgICByZXR1cm4gcGFyc2VGbG9hdCgoYnl0ZXMgLyBNYXRoLnBvdyhrLCBpKSkudG9GaXhlZCgyKSkgKyAnICcgKyBzaXplc1tpXTtcbiAgfVxufVxuXG4vLyBDTEkgaW50ZXJmYWNlXG5hc3luYyBmdW5jdGlvbiBtYWluKCk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBhcmdzID0gcHJvY2Vzcy5hcmd2LnNsaWNlKDIpO1xuICBcbiAgaWYgKGFyZ3MuaW5jbHVkZXMoJy0taGVscCcpIHx8IGFyZ3MuaW5jbHVkZXMoJy1oJykpIHtcbiAgICBkaXNwbGF5SGVscCgpO1xuICAgIHJldHVybjtcbiAgfVxuICBcbiAgY29uc3QgZGVidWdVdGlscyA9IG5ldyBEZWJ1Z1V0aWxzKCk7XG4gIGNvbnN0IGFjdGlvbiA9IGFyZ3NbMF0gfHwgJ3JlcG9ydCc7XG4gIFxuICBjb25zdCBvcHRpb25zOiBQYXJ0aWFsPERlYnVnT3B0aW9ucz4gPSB7XG4gICAgdmVyYm9zZTogYXJncy5pbmNsdWRlcygnLS12ZXJib3NlJykgfHwgYXJncy5pbmNsdWRlcygnLXYnKSxcbiAgICBvdXRwdXQ6IChhcmdzLmZpbmQoYXJnID0+IGFyZy5zdGFydHNXaXRoKCctLW91dHB1dD0nKSk/LnNwbGl0KCc9JylbMV0gYXMgYW55KSB8fCAnY29uc29sZScsXG4gICAgaW5jbHVkZVN5c3RlbUluZm86ICFhcmdzLmluY2x1ZGVzKCctLW5vLXN5c3RlbScpLFxuICAgIGluY2x1ZGVMb2dzOiAhYXJncy5pbmNsdWRlcygnLS1uby1sb2dzJyksXG4gICAgaW5jbHVkZUNvbmZpZzogIWFyZ3MuaW5jbHVkZXMoJy0tbm8tY29uZmlnJylcbiAgfTtcbiAgXG4gIHRyeSB7XG4gICAgc3dpdGNoIChhY3Rpb24pIHtcbiAgICAgIGNhc2UgJ3JlcG9ydCc6XG4gICAgICAgIGNvbnN0IHJlcG9ydCA9IGF3YWl0IGRlYnVnVXRpbHMuZ2VuZXJhdGVEZWJ1Z1JlcG9ydChvcHRpb25zKTtcbiAgICAgICAgXG4gICAgICAgIGlmIChvcHRpb25zLm91dHB1dCA9PT0gJ2ZpbGUnKSB7XG4gICAgICAgICAgY29uc3QgZmlsZW5hbWUgPSBhcmdzLmZpbmQoYXJnID0+IGFyZy5zdGFydHNXaXRoKCctLWZpbGU9JykpPy5zcGxpdCgnPScpWzFdO1xuICAgICAgICAgIGNvbnN0IHNhdmVkUGF0aCA9IGF3YWl0IGRlYnVnVXRpbHMuc2F2ZVJlcG9ydChyZXBvcnQsIGZpbGVuYW1lKTtcbiAgICAgICAgICBjb25zb2xlLmxvZyhg8J+ThCBEZWJ1ZyByZXBvcnQgc2F2ZWQgdG86ICR7c2F2ZWRQYXRofWApO1xuICAgICAgICB9IGVsc2UgaWYgKG9wdGlvbnMub3V0cHV0ID09PSAnanNvbicpIHtcbiAgICAgICAgICBjb25zb2xlLmxvZyhKU09OLnN0cmluZ2lmeShyZXBvcnQsIG51bGwsIDIpKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBkZWJ1Z1V0aWxzLmRpc3BsYXlSZXBvcnQocmVwb3J0LCBvcHRpb25zKTtcbiAgICAgICAgfVxuICAgICAgICBicmVhaztcbiAgICAgICAgXG4gICAgICBkZWZhdWx0OlxuICAgICAgICBjb25zb2xlLmVycm9yKGBVbmtub3duIGFjdGlvbjogJHthY3Rpb259YCk7XG4gICAgICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBjb25zb2xlLmVycm9yKGDinYwgRXJyb3I6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICBpZiAob3B0aW9ucy52ZXJib3NlKSB7XG4gICAgICBjb25zb2xlLmVycm9yKGVycm9yLnN0YWNrKTtcbiAgICB9XG4gICAgcHJvY2Vzcy5leGl0KDEpO1xuICB9XG59XG5cbmZ1bmN0aW9uIGRpc3BsYXlIZWxwKCk6IHZvaWQge1xuICBjb25zb2xlLmxvZyhgXG7wn5SNIERlYnVnIGFuZCBUcm91Ymxlc2hvb3RpbmcgVXRpbGl0aWVzXG5cblVzYWdlOiBucG0gcnVuIGRldjpkZWJ1ZyBbYWN0aW9uXSBbb3B0aW9uc11cblxuQWN0aW9uczpcbiAgcmVwb3J0ICAgICAgICAgICAgICAgICAgICAgR2VuZXJhdGUgY29tcHJlaGVuc2l2ZSBkZWJ1ZyByZXBvcnQgKGRlZmF1bHQpXG5cbk9wdGlvbnM6XG4gIC0tdmVyYm9zZSwgLXYgICAgICAgICAgICAgIEVuYWJsZSB2ZXJib3NlIG91dHB1dFxuICAtLW91dHB1dD08Zm9ybWF0PiAgICAgICAgICBPdXRwdXQgZm9ybWF0OiBjb25zb2xlLCBmaWxlLCBqc29uIChkZWZhdWx0OiBjb25zb2xlKVxuICAtLWZpbGU9PGZpbGVuYW1lPiAgICAgICAgICBDdXN0b20gZmlsZW5hbWUgZm9yIGZpbGUgb3V0cHV0XG4gIC0tbm8tc3lzdGVtICAgICAgICAgICAgICAgRXhjbHVkZSBzeXN0ZW0gaW5mb3JtYXRpb25cbiAgLS1uby1sb2dzICAgICAgICAgICAgICAgICBFeGNsdWRlIGxvZyBjb2xsZWN0aW9uXG4gIC0tbm8tY29uZmlnICAgICAgICAgICAgICAgRXhjbHVkZSBjb25maWd1cmF0aW9uIGRldGFpbHNcbiAgLS1oZWxwLCAtaCAgICAgICAgICAgICAgICBTaG93IHRoaXMgaGVscCBtZXNzYWdlXG5cbkV4YW1wbGVzOlxuICBucG0gcnVuIGRldjpkZWJ1ZyAgICAgICAgICAgICAgICAgICAgICAgICMgR2VuZXJhdGUgYW5kIGRpc3BsYXkgcmVwb3J0XG4gIG5wbSBydW4gZGV2OmRlYnVnIC0tdmVyYm9zZSAgICAgICAgICAgICAgIyBHZW5lcmF0ZSBkZXRhaWxlZCByZXBvcnRcbiAgbnBtIHJ1biBkZXY6ZGVidWcgLS1vdXRwdXQ9ZmlsZSAgICAgICAgICAjIFNhdmUgcmVwb3J0IHRvIGZpbGVcbiAgbnBtIHJ1biBkZXY6ZGVidWcgLS1vdXRwdXQ9anNvbiAgICAgICAgICAjIE91dHB1dCBhcyBKU09OXG4gIG5wbSBydW4gZGV2OmRlYnVnIC0tZmlsZT1teS1yZXBvcnQuanNvbiAgIyBTYXZlIHdpdGggY3VzdG9tIGZpbGVuYW1lXG5cblRoZSBkZWJ1ZyByZXBvcnQgaW5jbHVkZXM6XG4gIOKAoiBTeXN0ZW0gaW5mb3JtYXRpb24gKE9TLCBOb2RlLmpzLCBEb2NrZXIsIGV0Yy4pXG4gIOKAoiBTZXJ2aWNlIGhlYWx0aCBzdGF0dXNcbiAg4oCiIFBvcnQgdXNhZ2UgaW5mb3JtYXRpb25cbiAg4oCiIENvbmZpZ3VyYXRpb24gZGV0YWlsc1xuICDigKIgUmVjZW50IGxvZ3NcbiAg4oCiIFRyb3VibGVzaG9vdGluZyByZWNvbW1lbmRhdGlvbnNcblxuRW52aXJvbm1lbnQgVmFyaWFibGVzOlxuICBERUJVR19SRVBPUlRTX0RJUiAgICAgICAgICBDdXN0b20gZGlyZWN0b3J5IGZvciBkZWJ1ZyByZXBvcnRzXG4gIExPR19MRVZFTCAgICAgICAgICAgICAgICAgIFNldCBsb2dnaW5nIGxldmVsIGZvciBkZWJ1ZyB1dGlsaXRpZXNcbmApO1xufVxuXG5pZiAocmVxdWlyZS5tYWluID09PSBtb2R1bGUpIHtcbiAgbWFpbigpLmNhdGNoKChlcnJvcikgPT4ge1xuICAgIGNvbnNvbGUuZXJyb3IoJ+KdjCBGYXRhbCBlcnJvcjonLCBlcnJvci5tZXNzYWdlKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH0pO1xufVxuXG5leHBvcnQgeyBEZWJ1Z1V0aWxzLCBEZWJ1Z09wdGlvbnMsIERlYnVnUmVwb3J0LCBTeXN0ZW1JbmZvLCBTZXJ2aWNlSGVhbHRoIH07Il19