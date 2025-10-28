#!/usr/bin/env ts-node

/**
 * Maintenance Automation System
 * Provides automated cleanup, maintenance, and optimization tasks
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import { configManager } from './config-manager';
import { createLogger } from '../../shared/logger';

const logger = createLogger('maintenance-automation');

interface MaintenanceConfig {
  enabled: boolean;
  schedule: {
    daily: string[];
    weekly: string[];
    monthly: string[];
  };
  cleanup: {
    logs: {
      enabled: boolean;
      retentionDays: number;
      maxSizeMB: number;
    };
    metrics: {
      enabled: boolean;
      retentionDays: number;
    };
    builds: {
      enabled: boolean;
      retentionDays: number;
    };
    docker: {
      enabled: boolean;
      cleanImages: boolean;
      cleanVolumes: boolean;
      cleanNetworks: boolean;
    };
    temp: {
      enabled: boolean;
      directories: string[];
    };
  };
  optimization: {
    enabled: boolean;
    compressLogs: boolean;
    optimizeImages: boolean;
    defragmentDatabase: boolean;
  };
  monitoring: {
    enabled: boolean;
    diskSpaceThreshold: number;
    memoryThreshold: number;
  };
}

interface MaintenanceTask {
  name: string;
  description: string;
  category: 'cleanup' | 'optimization' | 'monitoring' | 'backup';
  frequency: 'daily' | 'weekly' | 'monthly' | 'manual';
  enabled: boolean;
  lastRun?: Date;
  nextRun?: Date;
  execute: () => Promise<MaintenanceResult>;
}

interface MaintenanceResult {
  success: boolean;
  message: string;
  details?: any;
  duration: number;
  bytesFreed?: number;
  filesProcessed?: number;
  error?: string;
}

interface MaintenanceReport {
  timestamp: Date;
  tasksRun: number;
  tasksSuccessful: number;
  tasksFailed: number;
  totalDuration: number;
  totalBytesFreed: number;
  results: { [taskName: string]: MaintenanceResult };
  recommendations: string[];
}

export class MaintenanceAutomation {
  private config: MaintenanceConfig;
  private appConfig = configManager.loadConfig();
  private tasks: Map<string, MaintenanceTask> = new Map();
  private isRunning = false;
  private schedulerInterval?: NodeJS.Timeout;

  constructor(config?: Partial<MaintenanceConfig>) {
    this.config = {
      enabled: true,
      schedule: {
        daily: ['cleanup-logs', 'cleanup-temp', 'monitor-resources'],
        weekly: ['cleanup-metrics', 'cleanup-builds', 'optimize-logs'],
        monthly: ['cleanup-docker', 'optimize-database']
      },
      cleanup: {
        logs: {
          enabled: true,
          retentionDays: 7,
          maxSizeMB: 100
        },
        metrics: {
          enabled: true,
          retentionDays: 30
        },
        builds: {
          enabled: true,
          retentionDays: 3
        },
        docker: {
          enabled: true,
          cleanImages: true,
          cleanVolumes: false,
          cleanNetworks: true
        },
        temp: {
          enabled: true,
          directories: [
            path.join(__dirname, '../../temp'),
            path.join(__dirname, '../../.tmp'),
            '/tmp/sam-*',
            '/tmp/docker-*'
          ]
        }
      },
      optimization: {
        enabled: true,
        compressLogs: true,
        optimizeImages: false,
        defragmentDatabase: false
      },
      monitoring: {
        enabled: true,
        diskSpaceThreshold: 0.9, // 90%
        memoryThreshold: 0.8 // 80%
      },
      ...config
    };

    this.initializeTasks();
  }

  /**
   * Initialize maintenance tasks
   */
  private initializeTasks(): void {
    const tasks: MaintenanceTask[] = [
      {
        name: 'cleanup-logs',
        description: 'Clean up old log files',
        category: 'cleanup',
        frequency: 'daily',
        enabled: this.config.cleanup.logs.enabled,
        execute: () => this.cleanupLogs()
      },
      {
        name: 'cleanup-metrics',
        description: 'Clean up old metric files',
        category: 'cleanup',
        frequency: 'weekly',
        enabled: this.config.cleanup.metrics.enabled,
        execute: () => this.cleanupMetrics()
      },
      {
        name: 'cleanup-builds',
        description: 'Clean up old build artifacts',
        category: 'cleanup',
        frequency: 'weekly',
        enabled: this.config.cleanup.builds.enabled,
        execute: () => this.cleanupBuilds()
      },
      {
        name: 'cleanup-docker',
        description: 'Clean up Docker resources',
        category: 'cleanup',
        frequency: 'monthly',
        enabled: this.config.cleanup.docker.enabled,
        execute: () => this.cleanupDocker()
      },
      {
        name: 'cleanup-temp',
        description: 'Clean up temporary files',
        category: 'cleanup',
        frequency: 'daily',
        enabled: this.config.cleanup.temp.enabled,
        execute: () => this.cleanupTemp()
      },
      {
        name: 'optimize-logs',
        description: 'Compress and optimize log files',
        category: 'optimization',
        frequency: 'weekly',
        enabled: this.config.optimization.enabled && this.config.optimization.compressLogs,
        execute: () => this.optimizeLogs()
      },
      {
        name: 'optimize-database',
        description: 'Optimize database performance',
        category: 'optimization',
        frequency: 'monthly',
        enabled: this.config.optimization.enabled && this.config.optimization.defragmentDatabase,
        execute: () => this.optimizeDatabase()
      },
      {
        name: 'monitor-resources',
        description: 'Monitor system resources',
        category: 'monitoring',
        frequency: 'daily',
        enabled: this.config.monitoring.enabled,
        execute: () => this.monitorResources()
      }
    ];

    tasks.forEach(task => {
      this.tasks.set(task.name, task);
    });

    logger.info('Maintenance tasks initialized', {
      totalTasks: tasks.length,
      enabledTasks: tasks.filter(t => t.enabled).length
    });
  }

  /**
   * Start maintenance automation
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Maintenance automation is already running');
      return;
    }

    if (!this.config.enabled) {
      logger.info('Maintenance automation is disabled');
      return;
    }

    logger.info('Starting maintenance automation');

    this.isRunning = true;

    // Run scheduler every hour
    this.schedulerInterval = setInterval(() => {
      this.runScheduledTasks().catch(error => {
        logger.error('Error running scheduled tasks', {}, error);
      });
    }, 60 * 60 * 1000); // Every hour

    // Run initial check
    this.runScheduledTasks().catch(error => {
      logger.error('Error in initial scheduled tasks run', {}, error);
    });

    console.log('🔧 Maintenance automation started');
  }

  /**
   * Stop maintenance automation
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    logger.info('Stopping maintenance automation');

    this.isRunning = false;

    if (this.schedulerInterval) {
      clearInterval(this.schedulerInterval);
      this.schedulerInterval = undefined;
    }

    console.log('🔧 Maintenance automation stopped');
  }

  /**
   * Run scheduled tasks
   */
  private async runScheduledTasks(): Promise<void> {
    const now = new Date();
    const tasksToRun: MaintenanceTask[] = [];

    // Check daily tasks
    if (now.getHours() === 2) { // Run at 2 AM
      const dailyTasks = this.config.schedule.daily
        .map(name => this.tasks.get(name))
        .filter((task): task is MaintenanceTask => task !== undefined && task.enabled);
      
      tasksToRun.push(...dailyTasks.filter(task => 
        !task.lastRun || this.daysSince(task.lastRun) >= 1
      ));
    }

    // Check weekly tasks
    if (now.getDay() === 0 && now.getHours() === 3) { // Sunday at 3 AM
      const weeklyTasks = this.config.schedule.weekly
        .map(name => this.tasks.get(name))
        .filter((task): task is MaintenanceTask => task !== undefined && task.enabled);
      
      tasksToRun.push(...weeklyTasks.filter(task => 
        !task.lastRun || this.daysSince(task.lastRun) >= 7
      ));
    }

    // Check monthly tasks
    if (now.getDate() === 1 && now.getHours() === 4) { // First day of month at 4 AM
      const monthlyTasks = this.config.schedule.monthly
        .map(name => this.tasks.get(name))
        .filter((task): task is MaintenanceTask => task !== undefined && task.enabled);
      
      tasksToRun.push(...monthlyTasks.filter(task => 
        !task.lastRun || this.daysSince(task.lastRun) >= 30
      ));
    }

    if (tasksToRun.length > 0) {
      logger.info(`Running ${tasksToRun.length} scheduled maintenance tasks`);
      await this.runTasks(tasksToRun.map(t => t.name));
    }
  }

  /**
   * Run specific maintenance tasks
   */
  async runTasks(taskNames: string[]): Promise<MaintenanceReport> {
    const startTime = Date.now();
    const results: { [taskName: string]: MaintenanceResult } = {};
    let totalBytesFreed = 0;
    let tasksSuccessful = 0;
    let tasksFailed = 0;

    logger.info('Running maintenance tasks', { tasks: taskNames });

    for (const taskName of taskNames) {
      const task = this.tasks.get(taskName);
      if (!task) {
        logger.warn(`Task not found: ${taskName}`);
        continue;
      }

      if (!task.enabled) {
        logger.info(`Task disabled: ${taskName}`);
        continue;
      }

      try {
        logger.info(`Running task: ${taskName}`);
        const result = await task.execute();
        
        results[taskName] = result;
        task.lastRun = new Date();
        
        if (result.success) {
          tasksSuccessful++;
          if (result.bytesFreed) {
            totalBytesFreed += result.bytesFreed;
          }
          logger.info(`Task completed: ${taskName}`, {
            duration: result.duration,
            bytesFreed: result.bytesFreed
          });
        } else {
          tasksFailed++;
          logger.error(`Task failed: ${taskName}`, { error: result.error });
        }

      } catch (error: any) {
        tasksFailed++;
        results[taskName] = {
          success: false,
          message: 'Task execution failed',
          duration: Date.now() - startTime,
          error: error.message
        };
        logger.error(`Task error: ${taskName}`, {}, error);
      }
    }

    const totalDuration = Date.now() - startTime;
    const recommendations = this.generateRecommendations(results);

    const report: MaintenanceReport = {
      timestamp: new Date(),
      tasksRun: taskNames.length,
      tasksSuccessful,
      tasksFailed,
      totalDuration,
      totalBytesFreed,
      results,
      recommendations
    };

    logger.info('Maintenance tasks completed', {
      tasksRun: taskNames.length,
      successful: tasksSuccessful,
      failed: tasksFailed,
      duration: totalDuration,
      bytesFreed: totalBytesFreed
    });

    return report;
  }

  /**
   * Clean up log files
   */
  private async cleanupLogs(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    let bytesFreed = 0;
    let filesProcessed = 0;

    try {
      const logsDir = path.join(__dirname, '../../logs');
      if (!fs.existsSync(logsDir)) {
        return {
          success: true,
          message: 'Logs directory does not exist',
          duration: Date.now() - startTime
        };
      }

      const cutoffTime = Date.now() - (this.config.cleanup.logs.retentionDays * 24 * 60 * 60 * 1000);
      const maxSize = this.config.cleanup.logs.maxSizeMB * 1024 * 1024;

      const files = fs.readdirSync(logsDir);
      
      for (const file of files) {
        const filePath = path.join(logsDir, file);
        const stats = fs.statSync(filePath);
        
        // Remove old files
        if (stats.mtime.getTime() < cutoffTime) {
          bytesFreed += stats.size;
          fs.unlinkSync(filePath);
          filesProcessed++;
          continue;
        }

        // Rotate large files
        if (stats.size > maxSize) {
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const rotatedPath = `${filePath}.${timestamp}`;
          
          fs.renameSync(filePath, rotatedPath);
          fs.writeFileSync(filePath, ''); // Create new empty file
          filesProcessed++;
        }
      }

      return {
        success: true,
        message: `Cleaned up ${filesProcessed} log files`,
        duration: Date.now() - startTime,
        bytesFreed,
        filesProcessed
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Log cleanup failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Clean up metric files
   */
  private async cleanupMetrics(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    let bytesFreed = 0;
    let filesProcessed = 0;

    try {
      const metricsDir = path.join(__dirname, '../../metrics');
      if (!fs.existsSync(metricsDir)) {
        return {
          success: true,
          message: 'Metrics directory does not exist',
          duration: Date.now() - startTime
        };
      }

      const cutoffTime = Date.now() - (this.config.cleanup.metrics.retentionDays * 24 * 60 * 60 * 1000);
      const files = fs.readdirSync(metricsDir);
      
      for (const file of files) {
        if (file.endsWith('.json')) {
          const filePath = path.join(metricsDir, file);
          const stats = fs.statSync(filePath);
          
          if (stats.mtime.getTime() < cutoffTime) {
            bytesFreed += stats.size;
            fs.unlinkSync(filePath);
            filesProcessed++;
          }
        }
      }

      return {
        success: true,
        message: `Cleaned up ${filesProcessed} metric files`,
        duration: Date.now() - startTime,
        bytesFreed,
        filesProcessed
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Metrics cleanup failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Clean up build artifacts
   */
  private async cleanupBuilds(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    let bytesFreed = 0;
    let filesProcessed = 0;

    try {
      const buildDirs = [
        path.join(__dirname, '../../dist'),
        path.join(__dirname, '../../coverage'),
        path.join(__dirname, '../../.nyc_output')
      ];

      // Add Lambda dist directories
      const lambdasDir = path.join(__dirname, '../lambdas');
      if (fs.existsSync(lambdasDir)) {
        const lambdaDirs = fs.readdirSync(lambdasDir);
        lambdaDirs.forEach(dir => {
          const distPath = path.join(lambdasDir, dir, 'dist');
          if (fs.existsSync(distPath)) {
            buildDirs.push(distPath);
          }
        });
      }

      const cutoffTime = Date.now() - (this.config.cleanup.builds.retentionDays * 24 * 60 * 60 * 1000);

      for (const buildDir of buildDirs) {
        if (fs.existsSync(buildDir)) {
          const result = await this.cleanDirectory(buildDir, cutoffTime);
          bytesFreed += result.bytesFreed;
          filesProcessed += result.filesProcessed;
        }
      }

      return {
        success: true,
        message: `Cleaned up ${filesProcessed} build files`,
        duration: Date.now() - startTime,
        bytesFreed,
        filesProcessed
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Build cleanup failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Clean up Docker resources
   */
  private async cleanupDocker(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    let bytesFreed = 0;

    try {
      const commands: string[] = [];

      if (this.config.cleanup.docker.cleanImages) {
        commands.push('docker image prune -f');
      }

      if (this.config.cleanup.docker.cleanVolumes) {
        commands.push('docker volume prune -f');
      }

      if (this.config.cleanup.docker.cleanNetworks) {
        commands.push('docker network prune -f');
      }

      for (const command of commands) {
        const result = await this.executeCommand(command);
        if (!result.success) {
          throw new Error(`Docker cleanup command failed: ${command}`);
        }
      }

      return {
        success: true,
        message: `Executed ${commands.length} Docker cleanup commands`,
        duration: Date.now() - startTime,
        bytesFreed
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Docker cleanup failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Clean up temporary files
   */
  private async cleanupTemp(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    let bytesFreed = 0;
    let filesProcessed = 0;

    try {
      for (const directory of this.config.cleanup.temp.directories) {
        if (directory.includes('*')) {
          // Handle glob patterns
          const result = await this.executeCommand(`rm -rf ${directory}`);
          if (result.success) {
            filesProcessed++;
          }
        } else if (fs.existsSync(directory)) {
          const result = await this.cleanDirectory(directory, 0); // Clean all files
          bytesFreed += result.bytesFreed;
          filesProcessed += result.filesProcessed;
        }
      }

      return {
        success: true,
        message: `Cleaned up ${filesProcessed} temporary files`,
        duration: Date.now() - startTime,
        bytesFreed,
        filesProcessed
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Temporary files cleanup failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Optimize log files
   */
  private async optimizeLogs(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    let bytesFreed = 0;
    let filesProcessed = 0;

    try {
      const logsDir = path.join(__dirname, '../../logs');
      if (!fs.existsSync(logsDir)) {
        return {
          success: true,
          message: 'Logs directory does not exist',
          duration: Date.now() - startTime
        };
      }

      const files = fs.readdirSync(logsDir).filter(file => file.endsWith('.log'));
      
      for (const file of files) {
        const filePath = path.join(logsDir, file);
        const stats = fs.statSync(filePath);
        
        if (stats.size > 1024 * 1024) { // Files larger than 1MB
          const compressedPath = `${filePath}.gz`;
          const result = await this.executeCommand(`gzip -c "${filePath}" > "${compressedPath}"`);
          
          if (result.success) {
            const compressedStats = fs.statSync(compressedPath);
            bytesFreed += stats.size - compressedStats.size;
            fs.unlinkSync(filePath); // Remove original
            filesProcessed++;
          }
        }
      }

      return {
        success: true,
        message: `Optimized ${filesProcessed} log files`,
        duration: Date.now() - startTime,
        bytesFreed,
        filesProcessed
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Log optimization failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Optimize database
   */
  private async optimizeDatabase(): Promise<MaintenanceResult> {
    const startTime = Date.now();

    try {
      // For DynamoDB Local, there's not much optimization we can do
      // This is a placeholder for future database optimization tasks
      
      return {
        success: true,
        message: 'Database optimization completed (no actions needed for DynamoDB Local)',
        duration: Date.now() - startTime
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Database optimization failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Monitor system resources
   */
  private async monitorResources(): Promise<MaintenanceResult> {
    const startTime = Date.now();
    const warnings: string[] = [];

    try {
      // Check disk space
      const diskResult = await this.executeCommand('df -h .');
      if (diskResult.success) {
        const diskUsage = this.parseDiskUsage(diskResult.output);
        if (diskUsage > this.config.monitoring.diskSpaceThreshold) {
          warnings.push(`High disk usage: ${(diskUsage * 100).toFixed(1)}%`);
        }
      }

      // Check memory usage
      const memResult = await this.executeCommand('free -m');
      if (memResult.success) {
        const memUsage = this.parseMemoryUsage(memResult.output);
        if (memUsage > this.config.monitoring.memoryThreshold) {
          warnings.push(`High memory usage: ${(memUsage * 100).toFixed(1)}%`);
        }
      }

      return {
        success: true,
        message: warnings.length > 0 
          ? `Resource monitoring completed with ${warnings.length} warnings`
          : 'Resource monitoring completed - all systems normal',
        duration: Date.now() - startTime,
        details: { warnings }
      };

    } catch (error: any) {
      return {
        success: false,
        message: 'Resource monitoring failed',
        duration: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Clean directory recursively
   */
  private async cleanDirectory(dirPath: string, cutoffTime: number): Promise<{ bytesFreed: number; filesProcessed: number }> {
    let bytesFreed = 0;
    let filesProcessed = 0;

    if (!fs.existsSync(dirPath)) {
      return { bytesFreed, filesProcessed };
    }

    const items = fs.readdirSync(dirPath);
    
    for (const item of items) {
      const itemPath = path.join(dirPath, item);
      const stats = fs.statSync(itemPath);
      
      if (stats.isDirectory()) {
        const result = await this.cleanDirectory(itemPath, cutoffTime);
        bytesFreed += result.bytesFreed;
        filesProcessed += result.filesProcessed;
        
        // Remove empty directories
        if (fs.readdirSync(itemPath).length === 0) {
          fs.rmdirSync(itemPath);
        }
      } else if (cutoffTime === 0 || stats.mtime.getTime() < cutoffTime) {
        bytesFreed += stats.size;
        fs.unlinkSync(itemPath);
        filesProcessed++;
      }
    }

    return { bytesFreed, filesProcessed };
  }

  /**
   * Execute shell command
   */
  private async executeCommand(command: string): Promise<{ success: boolean; output: string; error?: string }> {
    return new Promise((resolve) => {
      const [cmd, ...args] = command.split(' ');
      const process = spawn(cmd, args, { stdio: 'pipe' });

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
        resolve({
          success: code === 0,
          output: stdout,
          error: code !== 0 ? stderr : undefined
        });
      });
    });
  }

  /**
   * Parse disk usage from df output
   */
  private parseDiskUsage(output: string): number {
    const lines = output.split('\n');
    if (lines.length > 1) {
      const parts = lines[1].split(/\s+/);
      if (parts.length >= 5) {
        const usagePercent = parts[4].replace('%', '');
        return parseInt(usagePercent) / 100;
      }
    }
    return 0;
  }

  /**
   * Parse memory usage from free output
   */
  private parseMemoryUsage(output: string): number {
    const lines = output.split('\n');
    for (const line of lines) {
      if (line.startsWith('Mem:')) {
        const parts = line.split(/\s+/);
        if (parts.length >= 3) {
          const total = parseInt(parts[1]);
          const used = parseInt(parts[2]);
          return used / total;
        }
      }
    }
    return 0;
  }

  /**
   * Calculate days since date
   */
  private daysSince(date: Date): number {
    return Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
  }

  /**
   * Generate recommendations based on maintenance results
   */
  private generateRecommendations(results: { [taskName: string]: MaintenanceResult }): string[] {
    const recommendations: string[] = [];

    // Check for failed tasks
    const failedTasks = Object.entries(results).filter(([_, result]) => !result.success);
    if (failedTasks.length > 0) {
      recommendations.push(`${failedTasks.length} maintenance task(s) failed - check logs for details`);
    }

    // Check for high resource usage
    const resourceResult = results['monitor-resources'];
    if (resourceResult?.details?.warnings?.length > 0) {
      recommendations.push('High resource usage detected - consider cleanup or optimization');
    }

    // Check for large amount of data cleaned
    const totalBytesFreed = Object.values(results).reduce((sum, result) => 
      sum + (result.bytesFreed || 0), 0
    );
    
    if (totalBytesFreed > 100 * 1024 * 1024) { // More than 100MB
      recommendations.push('Large amount of data cleaned - consider adjusting retention policies');
    }

    return recommendations;
  }

  /**
   * Get maintenance statistics
   */
  getStats(): any {
    const enabledTasks = Array.from(this.tasks.values()).filter(t => t.enabled);
    const tasksWithLastRun = enabledTasks.filter(t => t.lastRun);

    return {
      isRunning: this.isRunning,
      totalTasks: this.tasks.size,
      enabledTasks: enabledTasks.length,
      tasksWithHistory: tasksWithLastRun.length,
      lastRunTimes: Object.fromEntries(
        tasksWithLastRun.map(t => [t.name, t.lastRun])
      )
    };
  }

  /**
   * Run maintenance tasks manually
   */
  async runManualMaintenance(taskNames?: string[]): Promise<MaintenanceReport> {
    const tasksToRun = taskNames || Array.from(this.tasks.keys());
    return this.runTasks(tasksToRun);
  }
}

// CLI interface
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    displayHelp();
    return;
  }
  
  const maintenance = new MaintenanceAutomation();
  const action = args[0] || 'start';
  
  try {
    switch (action) {
      case 'start':
        maintenance.start();
        
        // Keep running until interrupted
        process.on('SIGINT', () => {
          console.log('\n🛑 Stopping maintenance automation...');
          maintenance.stop();
          process.exit(0);
        });
        
        // Keep process alive
        await new Promise(() => {});
        break;
        
      case 'run':
        const taskNames = args.slice(1);
        const report = await maintenance.runManualMaintenance(taskNames.length > 0 ? taskNames : undefined);
        console.log(JSON.stringify(report, null, 2));
        break;
        
      case 'stats':
        const stats = maintenance.getStats();
        console.log(JSON.stringify(stats, null, 2));
        break;
        
      default:
        console.error(`Unknown action: ${action}`);
        displayHelp();
        process.exit(1);
    }
    
  } catch (error: any) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

function displayHelp(): void {
  console.log(`
🔧 Maintenance Automation System

Usage: npm run dev:maintenance [action] [options]

Actions:
  start                      Start automated maintenance (default)
  run [task1] [task2] ...    Run specific maintenance tasks manually
  stats                      Show maintenance statistics

Available Tasks:
  cleanup-logs              Clean up old log files
  cleanup-metrics           Clean up old metric files
  cleanup-builds            Clean up build artifacts
  cleanup-docker            Clean up Docker resources
  cleanup-temp              Clean up temporary files
  optimize-logs             Compress and optimize logs
  optimize-database         Optimize database performance
  monitor-resources         Monitor system resources

Options:
  --help, -h                Show this help message

Examples:
  npm run dev:maintenance                        # Start automated maintenance
  npm run dev:maintenance run                    # Run all tasks manually
  npm run dev:maintenance run cleanup-logs      # Run specific task
  npm run dev:maintenance stats                 # Show statistics

The maintenance system automatically runs:
  • Daily: Log cleanup, temp cleanup, resource monitoring
  • Weekly: Metrics cleanup, build cleanup, log optimization
  • Monthly: Docker cleanup, database optimization

Environment Variables:
  MAINTENANCE_ENABLED        Enable/disable maintenance automation
  LOG_RETENTION_DAYS         Days to keep log files
  METRICS_RETENTION_DAYS     Days to keep metric files
`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error('❌ Fatal error:', error.message);
    process.exit(1);
  });
}

export { MaintenanceAutomation, MaintenanceConfig, MaintenanceTask, MaintenanceResult, MaintenanceReport };