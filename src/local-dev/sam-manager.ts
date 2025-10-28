import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

export interface SAMConfig {
  templatePath: string;
  port: number;
  debugPort?: number;
  envVarsFile?: string;
  dockerNetwork?: string;
}

export interface SAMStatus {
  isRunning: boolean;
  pid?: number;
  port: number;
  startTime?: Date;
  functions: string[];
  errors: string[];
}

export interface FunctionDeployment {
  functionName: string;
  success: boolean;
  error?: string;
  deployTime: number;
}

export class SAMLocalManager {
  private config: SAMConfig;
  private process: ChildProcess | null = null;
  private logger = createLogger('sam-manager');
  private startTime: Date | null = null;
  private functions: string[] = [];

  constructor(config?: Partial<SAMConfig>) {
    const appConfig = configManager.loadConfig();
    
    this.config = {
      templatePath: path.join(__dirname, 'template.yaml'),
      port: appConfig.server.samPort,
      debugPort: 5858,
      envVarsFile: path.join(__dirname, 'sam-env-vars.json'),
      dockerNetwork: 'bridge',
      ...config
    };

    this.logger.info('SAM Local Manager initialized', {
      templatePath: this.config.templatePath,
      port: this.config.port,
      envVarsFile: this.config.envVarsFile
    });
  }

  /**
   * Start SAM Local API Gateway
   */
  async start(): Promise<void> {
    if (this.process) {
      this.logger.warn('SAM Local is already running');
      return;
    }

    // Validate template exists
    if (!fs.existsSync(this.config.templatePath)) {
      throw new Error(`SAM template not found: ${this.config.templatePath}`);
    }

    // Validate environment file exists
    if (this.config.envVarsFile && !fs.existsSync(this.config.envVarsFile)) {
      this.logger.warn('Environment file not found, continuing without it', {
        envVarsFile: this.config.envVarsFile
      });
      this.config.envVarsFile = undefined;
    }

    this.logger.info('Starting SAM Local API Gateway', {
      port: this.config.port,
      template: this.config.templatePath
    });

    const args = [
      'local',
      'start-api',
      '--template-file', this.config.templatePath,
      '--port', this.config.port.toString(),
      '--host', '0.0.0.0',
      '--docker-network', this.config.dockerNetwork || 'bridge'
    ];

    // Add environment variables file if specified
    if (this.config.envVarsFile) {
      args.push('--env-vars', this.config.envVarsFile);
    }

    // Add debug port if specified
    if (this.config.debugPort) {
      args.push('--debug-port', this.config.debugPort.toString());
    }

    return new Promise((resolve, reject) => {
      this.process = spawn('sam', args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          DOCKER_HOST: process.env.DOCKER_HOST || 'unix:///var/run/docker.sock'
        }
      });

      this.startTime = new Date();
      let startupComplete = false;

      // Handle process output
      this.process.stdout?.on('data', (data: Buffer) => {
        const output = data.toString();
        this.logger.debug('SAM Local stdout', { output: output.trim() });

        // Check for successful startup
        if (output.includes('Running on http://') && !startupComplete) {
          startupComplete = true;
          this.logger.info('SAM Local API Gateway started successfully', {
            port: this.config.port,
            pid: this.process?.pid
          });
          resolve();
        }

        // Extract function names from output
        const functionMatch = output.match(/Mounting (\w+) at/g);
        if (functionMatch) {
          functionMatch.forEach(match => {
            const functionName = match.replace('Mounting ', '').replace(' at', '');
            if (!this.functions.includes(functionName)) {
              this.functions.push(functionName);
            }
          });
        }
      });

      this.process.stderr?.on('data', (data: Buffer) => {
        const error = data.toString();
        this.logger.error('SAM Local stderr', { error: error.trim() });

        // Check for startup errors
        if (error.includes('Error:') || error.includes('Exception:')) {
          if (!startupComplete) {
            startupComplete = true;
            reject(new Error(`SAM Local startup failed: ${error.trim()}`));
          }
        }
      });

      this.process.on('error', (error) => {
        this.logger.error('SAM Local process error', {}, error);
        if (!startupComplete) {
          startupComplete = true;
          reject(error);
        }
      });

      this.process.on('exit', (code, signal) => {
        this.logger.info('SAM Local process exited', { code, signal });
        this.process = null;
        this.startTime = null;
        this.functions = [];
      });

      // Set timeout for startup
      setTimeout(() => {
        if (!startupComplete) {
          startupComplete = true;
          reject(new Error('SAM Local startup timeout'));
        }
      }, 60000); // 60 second timeout
    });
  }

  /**
   * Stop SAM Local
   */
  async stop(): Promise<void> {
    if (!this.process) {
      this.logger.warn('SAM Local is not running');
      return;
    }

    this.logger.info('Stopping SAM Local', { pid: this.process.pid });

    return new Promise((resolve) => {
      if (!this.process) {
        resolve();
        return;
      }

      this.process.on('exit', () => {
        this.logger.info('SAM Local stopped successfully');
        this.process = null;
        this.startTime = null;
        this.functions = [];
        resolve();
      });

      // Try graceful shutdown first
      this.process.kill('SIGTERM');

      // Force kill after 10 seconds
      setTimeout(() => {
        if (this.process) {
          this.logger.warn('Force killing SAM Local process');
          this.process.kill('SIGKILL');
        }
      }, 10000);
    });
  }

  /**
   * Restart SAM Local
   */
  async restart(): Promise<void> {
    this.logger.info('Restarting SAM Local');
    await this.stop();
    await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
    await this.start();
  }

  /**
   * Deploy a specific function (for hot-swap)
   */
  async deployFunction(functionName: string): Promise<FunctionDeployment> {
    const startTime = Date.now();
    
    this.logger.info('Deploying function', { functionName });

    try {
      // For SAM Local, we need to restart the entire service
      // In a real implementation, this would be more sophisticated
      await this.restart();
      
      const deployTime = Date.now() - startTime;
      
      this.logger.info('Function deployed successfully', {
        functionName,
        deployTime: `${deployTime}ms`
      });

      return {
        functionName,
        success: true,
        deployTime
      };
    } catch (error: any) {
      const deployTime = Date.now() - startTime;
      
      this.logger.error('Function deployment failed', {
        functionName,
        deployTime: `${deployTime}ms`
      }, error);

      return {
        functionName,
        success: false,
        error: error.message,
        deployTime
      };
    }
  }

  /**
   * Get SAM Local status
   */
  async getStatus(): Promise<SAMStatus> {
    const isRunning = this.process !== null && !this.process.killed;
    
    let errors: string[] = [];
    
    // Test connectivity if running
    if (isRunning) {
      try {
        await axios.get(`http://localhost:${this.config.port}/ping`, {
          timeout: 5000
        });
      } catch (error: any) {
        errors.push(`SAM Local not responding: ${error.message}`);
      }
    }

    return {
      isRunning,
      pid: this.process?.pid,
      port: this.config.port,
      startTime: this.startTime || undefined,
      functions: [...this.functions],
      errors
    };
  }

  /**
   * Check if SAM Local is healthy
   */
  async isHealthy(): Promise<boolean> {
    try {
      const status = await this.getStatus();
      return status.isRunning && status.errors.length === 0;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get function logs
   */
  async getFunctionLogs(functionName: string, lines: number = 100): Promise<string[]> {
    // In a real implementation, this would fetch logs from SAM Local
    // For now, return empty array
    this.logger.info('Getting function logs', { functionName, lines });
    return [];
  }

  /**
   * Invoke a function directly
   */
  async invokeFunction(functionName: string, payload: any): Promise<any> {
    if (!this.process) {
      throw new Error('SAM Local is not running');
    }

    this.logger.info('Invoking function directly', { functionName });

    try {
      const response = await axios.post(
        `http://localhost:${this.config.port}/${functionName}`,
        payload,
        {
          timeout: 30000,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error: any) {
      this.logger.error('Function invocation failed', { functionName }, error);
      throw error;
    }
  }

  /**
   * Get configuration
   */
  getConfig(): SAMConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<SAMConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.logger.info('SAM Local configuration updated', this.config);
  }
}

// Export singleton instance
export const samManager = new SAMLocalManager();