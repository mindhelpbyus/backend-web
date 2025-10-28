#!/usr/bin/env ts-node

/**
 * Debug and Troubleshooting Utilities
 * Provides comprehensive debugging tools for local development environment
 */

import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import axios from 'axios';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

const logger = createLogger('debug-utils');

interface DebugOptions {
  verbose: boolean;
  output: 'console' | 'file' | 'json';
  includeSystemInfo: boolean;
  includeLogs: boolean;
  includeConfig: boolean;
}

interface SystemInfo {
  platform: string;
  arch: string;
  nodeVersion: string;
  npmVersion: string;
  dockerVersion?: string;
  dockerComposeVersion?: string;
  samVersion?: string;
  memory: {
    total: number;
    free: number;
    used: number;
  };
  cpu: {
    model: string;
    cores: number;
    speed: number;
  };
}

interface ServiceHealth {
  name: string;
  status: 'healthy' | 'unhealthy' | 'unknown';
  url: string;
  responseTime?: number;
  error?: string;
  details?: any;
}

interface PortInfo {
  port: number;
  status: 'open' | 'closed' | 'unknown';
  process?: string;
  pid?: number;
}

interface DebugReport {
  timestamp: Date;
  systemInfo: SystemInfo;
  serviceHealth: ServiceHealth[];
  portStatus: PortInfo[];
  configuration: any;
  logs: { [service: string]: string[] };
  recommendations: string[];
}

export class DebugUtils {
  private config = configManager.loadConfig();

  constructor() {}

  /**
   * Generate comprehensive debug report
   */
  async generateDebugReport(options: Partial<DebugOptions> = {}): Promise<DebugReport> {
    logger.info('Generating debug report');

    const report: DebugReport = {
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
  async getSystemInfo(): Promise<SystemInfo> {
    const cpus = os.cpus();
    const memory = {
      total: os.totalmem(),
      free: os.freemem(),
      used: os.totalmem() - os.freemem()
    };

    const systemInfo: SystemInfo = {
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      npmVersion: await this.getCommandVersion('npm', ['--version']),
      memory,
      cpu: {
        model: cpus[0]?.model || 'Unknown',
        cores: cpus.length,
        speed: cpus[0]?.speed || 0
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
  async checkAllServices(): Promise<ServiceHealth[]> {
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
  async checkServiceHealth(service: { name: string; url: string }): Promise<ServiceHealth> {
    const startTime = Date.now();
    
    try {
      const response = await axios.get(service.url, {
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

    } catch (error: any) {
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
  async checkPorts(): Promise<PortInfo[]> {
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
  async checkPort(port: number): Promise<PortInfo> {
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
      } else {
        return {
          port,
          status: 'closed'
        };
      }

    } catch (error) {
      return {
        port,
        status: 'unknown',
        error: (error as Error).message
      };
    }
  }

  /**
   * Collect logs from various sources
   */
  async collectLogs(): Promise<{ [service: string]: string[] }> {
    const logs: { [service: string]: string[] } = {};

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

    } catch (error) {
      logger.warn('Failed to collect some logs', {}, error as Error);
    }

    return logs;
  }

  /**
   * Generate recommendations based on debug findings
   */
  private generateRecommendations(report: DebugReport): string[] {
    const recommendations: string[] = [];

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

    const missingPorts = expectedPorts.filter(port => 
      !openPorts.some(p => p.port === port)
    );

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
    const slowServices = report.serviceHealth.filter(s => 
      s.responseTime && s.responseTime > 5000
    );

    if (slowServices.length > 0) {
      recommendations.push(`Slow response times detected for: ${slowServices.map(s => s.name).join(', ')}`);
      recommendations.push('Consider restarting slow services or checking system resources.');
    }

    return recommendations;
  }

  /**
   * Display debug report in console
   */
  displayReport(report: DebugReport, options: Partial<DebugOptions> = {}): void {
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
  async saveReport(report: DebugReport, filename?: string): Promise<string> {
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

  private async getCommandVersion(command: string, args: string[]): Promise<string | undefined> {
    try {
      const result = await this.executeCommand(command, args, { timeout: 5000 });
      return result.success ? result.output.trim() : undefined;
    } catch (error) {
      return undefined;
    }
  }

  private async executeCommand(
    command: string,
    args: string[],
    options: {
      cwd?: string;
      timeout?: number;
      ignoreErrors?: boolean;
    } = {}
  ): Promise<{ success: boolean; output: string; error?: string }> {
    return new Promise((resolve) => {
      const process = spawn(command, args, {
        cwd: options.cwd || process.cwd(),
        stdio: 'pipe'
      });

      let stdout = '';
      let stderr = '';

      process.stdout?.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      process.stderr?.on('data', (data: Buffer) => {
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

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    displayHelp();
    return;
  }
  
  const debugUtils = new DebugUtils();
  const action = args[0] || 'report';
  
  const options: Partial<DebugOptions> = {
    verbose: args.includes('--verbose') || args.includes('-v'),
    output: (args.find(arg => arg.startsWith('--output='))?.split('=')[1] as any) || 'console',
    includeSystemInfo: !args.includes('--no-system'),
    includeLogs: !args.includes('--no-logs'),
    includeConfig: !args.includes('--no-config')
  };
  
  try {
    switch (action) {
      case 'report':
        const report = await debugUtils.generateDebugReport(options);
        
        if (options.output === 'file') {
          const filename = args.find(arg => arg.startsWith('--file='))?.split('=')[1];
          const savedPath = await debugUtils.saveReport(report, filename);
          console.log(`📄 Debug report saved to: ${savedPath}`);
        } else if (options.output === 'json') {
          console.log(JSON.stringify(report, null, 2));
        } else {
          debugUtils.displayReport(report, options);
        }
        break;
        
      default:
        console.error(`Unknown action: ${action}`);
        displayHelp();
        process.exit(1);
    }
    
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    if (options.verbose) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

function displayHelp(): void {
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

export { DebugUtils, DebugOptions, DebugReport, SystemInfo, ServiceHealth };