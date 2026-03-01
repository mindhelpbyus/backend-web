#!/usr/bin/env ts-node
"use strict";
/**
 * Maintenance Automation System
 * Provides automated cleanup, maintenance, and optimization tasks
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
exports.MaintenanceAutomation = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const child_process_1 = require("child_process");
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
const logger = (0, logger_1.createLogger)('maintenance-automation');
class MaintenanceAutomation {
    constructor(config) {
        this.appConfig = config_manager_1.configManager.loadConfig();
        this.tasks = new Map();
        this.isRunning = false;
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
    initializeTasks() {
        const tasks = [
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
    start() {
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
    stop() {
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
    async runScheduledTasks() {
        const now = new Date();
        const tasksToRun = [];
        // Check daily tasks
        if (now.getHours() === 2) { // Run at 2 AM
            const dailyTasks = this.config.schedule.daily
                .map(name => this.tasks.get(name))
                .filter((task) => task !== undefined && task.enabled);
            tasksToRun.push(...dailyTasks.filter(task => !task.lastRun || this.daysSince(task.lastRun) >= 1));
        }
        // Check weekly tasks
        if (now.getDay() === 0 && now.getHours() === 3) { // Sunday at 3 AM
            const weeklyTasks = this.config.schedule.weekly
                .map(name => this.tasks.get(name))
                .filter((task) => task !== undefined && task.enabled);
            tasksToRun.push(...weeklyTasks.filter(task => !task.lastRun || this.daysSince(task.lastRun) >= 7));
        }
        // Check monthly tasks
        if (now.getDate() === 1 && now.getHours() === 4) { // First day of month at 4 AM
            const monthlyTasks = this.config.schedule.monthly
                .map(name => this.tasks.get(name))
                .filter((task) => task !== undefined && task.enabled);
            tasksToRun.push(...monthlyTasks.filter(task => !task.lastRun || this.daysSince(task.lastRun) >= 30));
        }
        if (tasksToRun.length > 0) {
            logger.info(`Running ${tasksToRun.length} scheduled maintenance tasks`);
            await this.runTasks(tasksToRun.map(t => t.name));
        }
    }
    /**
     * Run specific maintenance tasks
     */
    async runTasks(taskNames) {
        const startTime = Date.now();
        const results = {};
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
                }
                else {
                    tasksFailed++;
                    logger.error(`Task failed: ${taskName}`, { error: result.error });
                }
            }
            catch (error) {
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
        const report = {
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
    async cleanupLogs() {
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
        }
        catch (error) {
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
    async cleanupMetrics() {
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
        }
        catch (error) {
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
    async cleanupBuilds() {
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
        }
        catch (error) {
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
    async cleanupDocker() {
        const startTime = Date.now();
        let bytesFreed = 0;
        try {
            const commands = [];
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
        }
        catch (error) {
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
    async cleanupTemp() {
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
                }
                else if (fs.existsSync(directory)) {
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
        }
        catch (error) {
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
    async optimizeLogs() {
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
        }
        catch (error) {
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
    async optimizeDatabase() {
        const startTime = Date.now();
        try {
            // For DynamoDB Local, there's not much optimization we can do
            // This is a placeholder for future database optimization tasks
            return {
                success: true,
                message: 'Database optimization completed (no actions needed for DynamoDB Local)',
                duration: Date.now() - startTime
            };
        }
        catch (error) {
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
    async monitorResources() {
        const startTime = Date.now();
        const warnings = [];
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
        }
        catch (error) {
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
    async cleanDirectory(dirPath, cutoffTime) {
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
            }
            else if (cutoffTime === 0 || stats.mtime.getTime() < cutoffTime) {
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
    async executeCommand(command) {
        return new Promise((resolve) => {
            var _a, _b;
            const [cmd, ...args] = command.split(' ');
            const process = (0, child_process_1.spawn)(cmd, args, { stdio: 'pipe' });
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
    parseDiskUsage(output) {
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
    parseMemoryUsage(output) {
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
    daysSince(date) {
        return Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
    }
    /**
     * Generate recommendations based on maintenance results
     */
    generateRecommendations(results) {
        var _a, _b;
        const recommendations = [];
        // Check for failed tasks
        const failedTasks = Object.entries(results).filter(([_, result]) => !result.success);
        if (failedTasks.length > 0) {
            recommendations.push(`${failedTasks.length} maintenance task(s) failed - check logs for details`);
        }
        // Check for high resource usage
        const resourceResult = results['monitor-resources'];
        if (((_b = (_a = resourceResult === null || resourceResult === void 0 ? void 0 : resourceResult.details) === null || _a === void 0 ? void 0 : _a.warnings) === null || _b === void 0 ? void 0 : _b.length) > 0) {
            recommendations.push('High resource usage detected - consider cleanup or optimization');
        }
        // Check for large amount of data cleaned
        const totalBytesFreed = Object.values(results).reduce((sum, result) => sum + (result.bytesFreed || 0), 0);
        if (totalBytesFreed > 100 * 1024 * 1024) { // More than 100MB
            recommendations.push('Large amount of data cleaned - consider adjusting retention policies');
        }
        return recommendations;
    }
    /**
     * Get maintenance statistics
     */
    getStats() {
        const enabledTasks = Array.from(this.tasks.values()).filter(t => t.enabled);
        const tasksWithLastRun = enabledTasks.filter(t => t.lastRun);
        return {
            isRunning: this.isRunning,
            totalTasks: this.tasks.size,
            enabledTasks: enabledTasks.length,
            tasksWithHistory: tasksWithLastRun.length,
            lastRunTimes: Object.fromEntries(tasksWithLastRun.map(t => [t.name, t.lastRun]))
        };
    }
    /**
     * Run maintenance tasks manually
     */
    async runManualMaintenance(taskNames) {
        const tasksToRun = taskNames || Array.from(this.tasks.keys());
        return this.runTasks(tasksToRun);
    }
}
exports.MaintenanceAutomation = MaintenanceAutomation;
// CLI interface
async function main() {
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
                await new Promise(() => { });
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
    }
    catch (error) {
        console.error(`❌ Error: ${error.message}`);
        process.exit(1);
    }
}
function displayHelp() {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWFpbnRlbmFuY2UtYXV0b21hdGlvbi5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIm1haW50ZW5hbmNlLWF1dG9tYXRpb24udHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7QUFFQTs7O0dBR0c7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUVILHVDQUF5QjtBQUN6QiwyQ0FBNkI7QUFDN0IsaURBQXNDO0FBQ3RDLHFEQUFpRDtBQUNqRCxnREFBbUQ7QUFFbkQsTUFBTSxNQUFNLEdBQUcsSUFBQSxxQkFBWSxFQUFDLHdCQUF3QixDQUFDLENBQUM7QUErRXRELE1BQWEscUJBQXFCO0lBT2hDLFlBQVksTUFBbUM7UUFMdkMsY0FBUyxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7UUFDdkMsVUFBSyxHQUFpQyxJQUFJLEdBQUcsRUFBRSxDQUFDO1FBQ2hELGNBQVMsR0FBRyxLQUFLLENBQUM7UUFJeEIsSUFBSSxDQUFDLE1BQU0sR0FBRztZQUNaLE9BQU8sRUFBRSxJQUFJO1lBQ2IsUUFBUSxFQUFFO2dCQUNSLEtBQUssRUFBRSxDQUFDLGNBQWMsRUFBRSxjQUFjLEVBQUUsbUJBQW1CLENBQUM7Z0JBQzVELE1BQU0sRUFBRSxDQUFDLGlCQUFpQixFQUFFLGdCQUFnQixFQUFFLGVBQWUsQ0FBQztnQkFDOUQsT0FBTyxFQUFFLENBQUMsZ0JBQWdCLEVBQUUsbUJBQW1CLENBQUM7YUFDakQ7WUFDRCxPQUFPLEVBQUU7Z0JBQ1AsSUFBSSxFQUFFO29CQUNKLE9BQU8sRUFBRSxJQUFJO29CQUNiLGFBQWEsRUFBRSxDQUFDO29CQUNoQixTQUFTLEVBQUUsR0FBRztpQkFDZjtnQkFDRCxPQUFPLEVBQUU7b0JBQ1AsT0FBTyxFQUFFLElBQUk7b0JBQ2IsYUFBYSxFQUFFLEVBQUU7aUJBQ2xCO2dCQUNELE1BQU0sRUFBRTtvQkFDTixPQUFPLEVBQUUsSUFBSTtvQkFDYixhQUFhLEVBQUUsQ0FBQztpQkFDakI7Z0JBQ0QsTUFBTSxFQUFFO29CQUNOLE9BQU8sRUFBRSxJQUFJO29CQUNiLFdBQVcsRUFBRSxJQUFJO29CQUNqQixZQUFZLEVBQUUsS0FBSztvQkFDbkIsYUFBYSxFQUFFLElBQUk7aUJBQ3BCO2dCQUNELElBQUksRUFBRTtvQkFDSixPQUFPLEVBQUUsSUFBSTtvQkFDYixXQUFXLEVBQUU7d0JBQ1gsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDO3dCQUNsQyxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxZQUFZLENBQUM7d0JBQ2xDLFlBQVk7d0JBQ1osZUFBZTtxQkFDaEI7aUJBQ0Y7YUFDRjtZQUNELFlBQVksRUFBRTtnQkFDWixPQUFPLEVBQUUsSUFBSTtnQkFDYixZQUFZLEVBQUUsSUFBSTtnQkFDbEIsY0FBYyxFQUFFLEtBQUs7Z0JBQ3JCLGtCQUFrQixFQUFFLEtBQUs7YUFDMUI7WUFDRCxVQUFVLEVBQUU7Z0JBQ1YsT0FBTyxFQUFFLElBQUk7Z0JBQ2Isa0JBQWtCLEVBQUUsR0FBRyxFQUFFLE1BQU07Z0JBQy9CLGVBQWUsRUFBRSxHQUFHLENBQUMsTUFBTTthQUM1QjtZQUNELEdBQUcsTUFBTTtTQUNWLENBQUM7UUFFRixJQUFJLENBQUMsZUFBZSxFQUFFLENBQUM7SUFDekIsQ0FBQztJQUVEOztPQUVHO0lBQ0ssZUFBZTtRQUNyQixNQUFNLEtBQUssR0FBc0I7WUFDL0I7Z0JBQ0UsSUFBSSxFQUFFLGNBQWM7Z0JBQ3BCLFdBQVcsRUFBRSx3QkFBd0I7Z0JBQ3JDLFFBQVEsRUFBRSxTQUFTO2dCQUNuQixTQUFTLEVBQUUsT0FBTztnQkFDbEIsT0FBTyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLElBQUksQ0FBQyxPQUFPO2dCQUN6QyxPQUFPLEVBQUUsR0FBRyxFQUFFLENBQUMsSUFBSSxDQUFDLFdBQVcsRUFBRTthQUNsQztZQUNEO2dCQUNFLElBQUksRUFBRSxpQkFBaUI7Z0JBQ3ZCLFdBQVcsRUFBRSwyQkFBMkI7Z0JBQ3hDLFFBQVEsRUFBRSxTQUFTO2dCQUNuQixTQUFTLEVBQUUsUUFBUTtnQkFDbkIsT0FBTyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLE9BQU8sQ0FBQyxPQUFPO2dCQUM1QyxPQUFPLEVBQUUsR0FBRyxFQUFFLENBQUMsSUFBSSxDQUFDLGNBQWMsRUFBRTthQUNyQztZQUNEO2dCQUNFLElBQUksRUFBRSxnQkFBZ0I7Z0JBQ3RCLFdBQVcsRUFBRSw4QkFBOEI7Z0JBQzNDLFFBQVEsRUFBRSxTQUFTO2dCQUNuQixTQUFTLEVBQUUsUUFBUTtnQkFDbkIsT0FBTyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLE1BQU0sQ0FBQyxPQUFPO2dCQUMzQyxPQUFPLEVBQUUsR0FBRyxFQUFFLENBQUMsSUFBSSxDQUFDLGFBQWEsRUFBRTthQUNwQztZQUNEO2dCQUNFLElBQUksRUFBRSxnQkFBZ0I7Z0JBQ3RCLFdBQVcsRUFBRSwyQkFBMkI7Z0JBQ3hDLFFBQVEsRUFBRSxTQUFTO2dCQUNuQixTQUFTLEVBQUUsU0FBUztnQkFDcEIsT0FBTyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLE1BQU0sQ0FBQyxPQUFPO2dCQUMzQyxPQUFPLEVBQUUsR0FBRyxFQUFFLENBQUMsSUFBSSxDQUFDLGFBQWEsRUFBRTthQUNwQztZQUNEO2dCQUNFLElBQUksRUFBRSxjQUFjO2dCQUNwQixXQUFXLEVBQUUsMEJBQTBCO2dCQUN2QyxRQUFRLEVBQUUsU0FBUztnQkFDbkIsU0FBUyxFQUFFLE9BQU87Z0JBQ2xCLE9BQU8sRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsT0FBTztnQkFDekMsT0FBTyxFQUFFLEdBQUcsRUFBRSxDQUFDLElBQUksQ0FBQyxXQUFXLEVBQUU7YUFDbEM7WUFDRDtnQkFDRSxJQUFJLEVBQUUsZUFBZTtnQkFDckIsV0FBVyxFQUFFLGlDQUFpQztnQkFDOUMsUUFBUSxFQUFFLGNBQWM7Z0JBQ3hCLFNBQVMsRUFBRSxRQUFRO2dCQUNuQixPQUFPLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxZQUFZLENBQUMsT0FBTyxJQUFJLElBQUksQ0FBQyxNQUFNLENBQUMsWUFBWSxDQUFDLFlBQVk7Z0JBQ2xGLE9BQU8sRUFBRSxHQUFHLEVBQUUsQ0FBQyxJQUFJLENBQUMsWUFBWSxFQUFFO2FBQ25DO1lBQ0Q7Z0JBQ0UsSUFBSSxFQUFFLG1CQUFtQjtnQkFDekIsV0FBVyxFQUFFLCtCQUErQjtnQkFDNUMsUUFBUSxFQUFFLGNBQWM7Z0JBQ3hCLFNBQVMsRUFBRSxTQUFTO2dCQUNwQixPQUFPLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxZQUFZLENBQUMsT0FBTyxJQUFJLElBQUksQ0FBQyxNQUFNLENBQUMsWUFBWSxDQUFDLGtCQUFrQjtnQkFDeEYsT0FBTyxFQUFFLEdBQUcsRUFBRSxDQUFDLElBQUksQ0FBQyxnQkFBZ0IsRUFBRTthQUN2QztZQUNEO2dCQUNFLElBQUksRUFBRSxtQkFBbUI7Z0JBQ3pCLFdBQVcsRUFBRSwwQkFBMEI7Z0JBQ3ZDLFFBQVEsRUFBRSxZQUFZO2dCQUN0QixTQUFTLEVBQUUsT0FBTztnQkFDbEIsT0FBTyxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxDQUFDLE9BQU87Z0JBQ3ZDLE9BQU8sRUFBRSxHQUFHLEVBQUUsQ0FBQyxJQUFJLENBQUMsZ0JBQWdCLEVBQUU7YUFDdkM7U0FDRixDQUFDO1FBRUYsS0FBSyxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsRUFBRTtZQUNuQixJQUFJLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsSUFBSSxFQUFFLElBQUksQ0FBQyxDQUFDO1FBQ2xDLENBQUMsQ0FBQyxDQUFDO1FBRUgsTUFBTSxDQUFDLElBQUksQ0FBQywrQkFBK0IsRUFBRTtZQUMzQyxVQUFVLEVBQUUsS0FBSyxDQUFDLE1BQU07WUFDeEIsWUFBWSxFQUFFLEtBQUssQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLEVBQUUsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLENBQUMsTUFBTTtTQUNsRCxDQUFDLENBQUM7SUFDTCxDQUFDO0lBRUQ7O09BRUc7SUFDSCxLQUFLO1FBQ0gsSUFBSSxJQUFJLENBQUMsU0FBUyxFQUFFLENBQUM7WUFDbkIsTUFBTSxDQUFDLElBQUksQ0FBQywyQ0FBMkMsQ0FBQyxDQUFDO1lBQ3pELE9BQU87UUFDVCxDQUFDO1FBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUM7WUFDekIsTUFBTSxDQUFDLElBQUksQ0FBQyxvQ0FBb0MsQ0FBQyxDQUFDO1lBQ2xELE9BQU87UUFDVCxDQUFDO1FBRUQsTUFBTSxDQUFDLElBQUksQ0FBQyxpQ0FBaUMsQ0FBQyxDQUFDO1FBRS9DLElBQUksQ0FBQyxTQUFTLEdBQUcsSUFBSSxDQUFDO1FBRXRCLDJCQUEyQjtRQUMzQixJQUFJLENBQUMsaUJBQWlCLEdBQUcsV0FBVyxDQUFDLEdBQUcsRUFBRTtZQUN4QyxJQUFJLENBQUMsaUJBQWlCLEVBQUUsQ0FBQyxLQUFLLENBQUMsS0FBSyxDQUFDLEVBQUU7Z0JBQ3JDLE1BQU0sQ0FBQyxLQUFLLENBQUMsK0JBQStCLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBQzNELENBQUMsQ0FBQyxDQUFDO1FBQ0wsQ0FBQyxFQUFFLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUMsQ0FBQyxhQUFhO1FBRWpDLG9CQUFvQjtRQUNwQixJQUFJLENBQUMsaUJBQWlCLEVBQUUsQ0FBQyxLQUFLLENBQUMsS0FBSyxDQUFDLEVBQUU7WUFDckMsTUFBTSxDQUFDLEtBQUssQ0FBQyxzQ0FBc0MsRUFBRSxFQUFFLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFDbEUsQ0FBQyxDQUFDLENBQUM7UUFFSCxPQUFPLENBQUMsR0FBRyxDQUFDLG1DQUFtQyxDQUFDLENBQUM7SUFDbkQsQ0FBQztJQUVEOztPQUVHO0lBQ0gsSUFBSTtRQUNGLElBQUksQ0FBQyxJQUFJLENBQUMsU0FBUyxFQUFFLENBQUM7WUFDcEIsT0FBTztRQUNULENBQUM7UUFFRCxNQUFNLENBQUMsSUFBSSxDQUFDLGlDQUFpQyxDQUFDLENBQUM7UUFFL0MsSUFBSSxDQUFDLFNBQVMsR0FBRyxLQUFLLENBQUM7UUFFdkIsSUFBSSxJQUFJLENBQUMsaUJBQWlCLEVBQUUsQ0FBQztZQUMzQixhQUFhLENBQUMsSUFBSSxDQUFDLGlCQUFpQixDQUFDLENBQUM7WUFDdEMsSUFBSSxDQUFDLGlCQUFpQixHQUFHLFNBQVMsQ0FBQztRQUNyQyxDQUFDO1FBRUQsT0FBTyxDQUFDLEdBQUcsQ0FBQyxtQ0FBbUMsQ0FBQyxDQUFDO0lBQ25ELENBQUM7SUFFRDs7T0FFRztJQUNLLEtBQUssQ0FBQyxpQkFBaUI7UUFDN0IsTUFBTSxHQUFHLEdBQUcsSUFBSSxJQUFJLEVBQUUsQ0FBQztRQUN2QixNQUFNLFVBQVUsR0FBc0IsRUFBRSxDQUFDO1FBRXpDLG9CQUFvQjtRQUNwQixJQUFJLEdBQUcsQ0FBQyxRQUFRLEVBQUUsS0FBSyxDQUFDLEVBQUUsQ0FBQyxDQUFDLGNBQWM7WUFDeEMsTUFBTSxVQUFVLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxRQUFRLENBQUMsS0FBSztpQkFDMUMsR0FBRyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsSUFBSSxDQUFDLEtBQUssQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLENBQUM7aUJBQ2pDLE1BQU0sQ0FBQyxDQUFDLElBQUksRUFBMkIsRUFBRSxDQUFDLElBQUksS0FBSyxTQUFTLElBQUksSUFBSSxDQUFDLE9BQU8sQ0FBQyxDQUFDO1lBRWpGLFVBQVUsQ0FBQyxJQUFJLENBQUMsR0FBRyxVQUFVLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQzFDLENBQUMsSUFBSSxDQUFDLE9BQU8sSUFBSSxJQUFJLENBQUMsU0FBUyxDQUFDLElBQUksQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDLENBQ25ELENBQUMsQ0FBQztRQUNMLENBQUM7UUFFRCxxQkFBcUI7UUFDckIsSUFBSSxHQUFHLENBQUMsTUFBTSxFQUFFLEtBQUssQ0FBQyxJQUFJLEdBQUcsQ0FBQyxRQUFRLEVBQUUsS0FBSyxDQUFDLEVBQUUsQ0FBQyxDQUFDLGlCQUFpQjtZQUNqRSxNQUFNLFdBQVcsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLFFBQVEsQ0FBQyxNQUFNO2lCQUM1QyxHQUFHLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsQ0FBQztpQkFDakMsTUFBTSxDQUFDLENBQUMsSUFBSSxFQUEyQixFQUFFLENBQUMsSUFBSSxLQUFLLFNBQVMsSUFBSSxJQUFJLENBQUMsT0FBTyxDQUFDLENBQUM7WUFFakYsVUFBVSxDQUFDLElBQUksQ0FBQyxHQUFHLFdBQVcsQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FDM0MsQ0FBQyxJQUFJLENBQUMsT0FBTyxJQUFJLElBQUksQ0FBQyxTQUFTLENBQUMsSUFBSSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FDbkQsQ0FBQyxDQUFDO1FBQ0wsQ0FBQztRQUVELHNCQUFzQjtRQUN0QixJQUFJLEdBQUcsQ0FBQyxPQUFPLEVBQUUsS0FBSyxDQUFDLElBQUksR0FBRyxDQUFDLFFBQVEsRUFBRSxLQUFLLENBQUMsRUFBRSxDQUFDLENBQUMsNkJBQTZCO1lBQzlFLE1BQU0sWUFBWSxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsUUFBUSxDQUFDLE9BQU87aUJBQzlDLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUMsR0FBRyxDQUFDLElBQUksQ0FBQyxDQUFDO2lCQUNqQyxNQUFNLENBQUMsQ0FBQyxJQUFJLEVBQTJCLEVBQUUsQ0FBQyxJQUFJLEtBQUssU0FBUyxJQUFJLElBQUksQ0FBQyxPQUFPLENBQUMsQ0FBQztZQUVqRixVQUFVLENBQUMsSUFBSSxDQUFDLEdBQUcsWUFBWSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUM1QyxDQUFDLElBQUksQ0FBQyxPQUFPLElBQUksSUFBSSxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsT0FBTyxDQUFDLElBQUksRUFBRSxDQUNwRCxDQUFDLENBQUM7UUFDTCxDQUFDO1FBRUQsSUFBSSxVQUFVLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQzFCLE1BQU0sQ0FBQyxJQUFJLENBQUMsV0FBVyxVQUFVLENBQUMsTUFBTSw4QkFBOEIsQ0FBQyxDQUFDO1lBQ3hFLE1BQU0sSUFBSSxDQUFDLFFBQVEsQ0FBQyxVQUFVLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUM7UUFDbkQsQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILEtBQUssQ0FBQyxRQUFRLENBQUMsU0FBbUI7UUFDaEMsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLE1BQU0sT0FBTyxHQUE4QyxFQUFFLENBQUM7UUFDOUQsSUFBSSxlQUFlLEdBQUcsQ0FBQyxDQUFDO1FBQ3hCLElBQUksZUFBZSxHQUFHLENBQUMsQ0FBQztRQUN4QixJQUFJLFdBQVcsR0FBRyxDQUFDLENBQUM7UUFFcEIsTUFBTSxDQUFDLElBQUksQ0FBQywyQkFBMkIsRUFBRSxFQUFFLEtBQUssRUFBRSxTQUFTLEVBQUUsQ0FBQyxDQUFDO1FBRS9ELEtBQUssTUFBTSxRQUFRLElBQUksU0FBUyxFQUFFLENBQUM7WUFDakMsTUFBTSxJQUFJLEdBQUcsSUFBSSxDQUFDLEtBQUssQ0FBQyxHQUFHLENBQUMsUUFBUSxDQUFDLENBQUM7WUFDdEMsSUFBSSxDQUFDLElBQUksRUFBRSxDQUFDO2dCQUNWLE1BQU0sQ0FBQyxJQUFJLENBQUMsbUJBQW1CLFFBQVEsRUFBRSxDQUFDLENBQUM7Z0JBQzNDLFNBQVM7WUFDWCxDQUFDO1lBRUQsSUFBSSxDQUFDLElBQUksQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDbEIsTUFBTSxDQUFDLElBQUksQ0FBQyxrQkFBa0IsUUFBUSxFQUFFLENBQUMsQ0FBQztnQkFDMUMsU0FBUztZQUNYLENBQUM7WUFFRCxJQUFJLENBQUM7Z0JBQ0gsTUFBTSxDQUFDLElBQUksQ0FBQyxpQkFBaUIsUUFBUSxFQUFFLENBQUMsQ0FBQztnQkFDekMsTUFBTSxNQUFNLEdBQUcsTUFBTSxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUM7Z0JBRXBDLE9BQU8sQ0FBQyxRQUFRLENBQUMsR0FBRyxNQUFNLENBQUM7Z0JBQzNCLElBQUksQ0FBQyxPQUFPLEdBQUcsSUFBSSxJQUFJLEVBQUUsQ0FBQztnQkFFMUIsSUFBSSxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUM7b0JBQ25CLGVBQWUsRUFBRSxDQUFDO29CQUNsQixJQUFJLE1BQU0sQ0FBQyxVQUFVLEVBQUUsQ0FBQzt3QkFDdEIsZUFBZSxJQUFJLE1BQU0sQ0FBQyxVQUFVLENBQUM7b0JBQ3ZDLENBQUM7b0JBQ0QsTUFBTSxDQUFDLElBQUksQ0FBQyxtQkFBbUIsUUFBUSxFQUFFLEVBQUU7d0JBQ3pDLFFBQVEsRUFBRSxNQUFNLENBQUMsUUFBUTt3QkFDekIsVUFBVSxFQUFFLE1BQU0sQ0FBQyxVQUFVO3FCQUM5QixDQUFDLENBQUM7Z0JBQ0wsQ0FBQztxQkFBTSxDQUFDO29CQUNOLFdBQVcsRUFBRSxDQUFDO29CQUNkLE1BQU0sQ0FBQyxLQUFLLENBQUMsZ0JBQWdCLFFBQVEsRUFBRSxFQUFFLEVBQUUsS0FBSyxFQUFFLE1BQU0sQ0FBQyxLQUFLLEVBQUUsQ0FBQyxDQUFDO2dCQUNwRSxDQUFDO1lBRUgsQ0FBQztZQUFDLE9BQU8sS0FBVSxFQUFFLENBQUM7Z0JBQ3BCLFdBQVcsRUFBRSxDQUFDO2dCQUNkLE9BQU8sQ0FBQyxRQUFRLENBQUMsR0FBRztvQkFDbEIsT0FBTyxFQUFFLEtBQUs7b0JBQ2QsT0FBTyxFQUFFLHVCQUF1QjtvQkFDaEMsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO29CQUNoQyxLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87aUJBQ3JCLENBQUM7Z0JBQ0YsTUFBTSxDQUFDLEtBQUssQ0FBQyxlQUFlLFFBQVEsRUFBRSxFQUFFLEVBQUUsRUFBRSxLQUFLLENBQUMsQ0FBQztZQUNyRCxDQUFDO1FBQ0gsQ0FBQztRQUVELE1BQU0sYUFBYSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTLENBQUM7UUFDN0MsTUFBTSxlQUFlLEdBQUcsSUFBSSxDQUFDLHVCQUF1QixDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBRTlELE1BQU0sTUFBTSxHQUFzQjtZQUNoQyxTQUFTLEVBQUUsSUFBSSxJQUFJLEVBQUU7WUFDckIsUUFBUSxFQUFFLFNBQVMsQ0FBQyxNQUFNO1lBQzFCLGVBQWU7WUFDZixXQUFXO1lBQ1gsYUFBYTtZQUNiLGVBQWU7WUFDZixPQUFPO1lBQ1AsZUFBZTtTQUNoQixDQUFDO1FBRUYsTUFBTSxDQUFDLElBQUksQ0FBQyw2QkFBNkIsRUFBRTtZQUN6QyxRQUFRLEVBQUUsU0FBUyxDQUFDLE1BQU07WUFDMUIsVUFBVSxFQUFFLGVBQWU7WUFDM0IsTUFBTSxFQUFFLFdBQVc7WUFDbkIsUUFBUSxFQUFFLGFBQWE7WUFDdkIsVUFBVSxFQUFFLGVBQWU7U0FDNUIsQ0FBQyxDQUFDO1FBRUgsT0FBTyxNQUFNLENBQUM7SUFDaEIsQ0FBQztJQUVEOztPQUVHO0lBQ0ssS0FBSyxDQUFDLFdBQVc7UUFDdkIsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLElBQUksVUFBVSxHQUFHLENBQUMsQ0FBQztRQUNuQixJQUFJLGNBQWMsR0FBRyxDQUFDLENBQUM7UUFFdkIsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDLENBQUM7WUFDbkQsSUFBSSxDQUFDLEVBQUUsQ0FBQyxVQUFVLENBQUMsT0FBTyxDQUFDLEVBQUUsQ0FBQztnQkFDNUIsT0FBTztvQkFDTCxPQUFPLEVBQUUsSUFBSTtvQkFDYixPQUFPLEVBQUUsK0JBQStCO29CQUN4QyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7aUJBQ2pDLENBQUM7WUFDSixDQUFDO1lBRUQsTUFBTSxVQUFVLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsSUFBSSxDQUFDLGFBQWEsR0FBRyxFQUFFLEdBQUcsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJLENBQUMsQ0FBQztZQUMvRixNQUFNLE9BQU8sR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxJQUFJLENBQUMsU0FBUyxHQUFHLElBQUksR0FBRyxJQUFJLENBQUM7WUFFakUsTUFBTSxLQUFLLEdBQUcsRUFBRSxDQUFDLFdBQVcsQ0FBQyxPQUFPLENBQUMsQ0FBQztZQUV0QyxLQUFLLE1BQU0sSUFBSSxJQUFJLEtBQUssRUFBRSxDQUFDO2dCQUN6QixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLE9BQU8sRUFBRSxJQUFJLENBQUMsQ0FBQztnQkFDMUMsTUFBTSxLQUFLLEdBQUcsRUFBRSxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUMsQ0FBQztnQkFFcEMsbUJBQW1CO2dCQUNuQixJQUFJLEtBQUssQ0FBQyxLQUFLLENBQUMsT0FBTyxFQUFFLEdBQUcsVUFBVSxFQUFFLENBQUM7b0JBQ3ZDLFVBQVUsSUFBSSxLQUFLLENBQUMsSUFBSSxDQUFDO29CQUN6QixFQUFFLENBQUMsVUFBVSxDQUFDLFFBQVEsQ0FBQyxDQUFDO29CQUN4QixjQUFjLEVBQUUsQ0FBQztvQkFDakIsU0FBUztnQkFDWCxDQUFDO2dCQUVELHFCQUFxQjtnQkFDckIsSUFBSSxLQUFLLENBQUMsSUFBSSxHQUFHLE9BQU8sRUFBRSxDQUFDO29CQUN6QixNQUFNLFNBQVMsR0FBRyxJQUFJLElBQUksRUFBRSxDQUFDLFdBQVcsRUFBRSxDQUFDLE9BQU8sQ0FBQyxPQUFPLEVBQUUsR0FBRyxDQUFDLENBQUM7b0JBQ2pFLE1BQU0sV0FBVyxHQUFHLEdBQUcsUUFBUSxJQUFJLFNBQVMsRUFBRSxDQUFDO29CQUUvQyxFQUFFLENBQUMsVUFBVSxDQUFDLFFBQVEsRUFBRSxXQUFXLENBQUMsQ0FBQztvQkFDckMsRUFBRSxDQUFDLGFBQWEsQ0FBQyxRQUFRLEVBQUUsRUFBRSxDQUFDLENBQUMsQ0FBQyx3QkFBd0I7b0JBQ3hELGNBQWMsRUFBRSxDQUFDO2dCQUNuQixDQUFDO1lBQ0gsQ0FBQztZQUVELE9BQU87Z0JBQ0wsT0FBTyxFQUFFLElBQUk7Z0JBQ2IsT0FBTyxFQUFFLGNBQWMsY0FBYyxZQUFZO2dCQUNqRCxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7Z0JBQ2hDLFVBQVU7Z0JBQ1YsY0FBYzthQUNmLENBQUM7UUFFSixDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixPQUFPO2dCQUNMLE9BQU8sRUFBRSxLQUFLO2dCQUNkLE9BQU8sRUFBRSxvQkFBb0I7Z0JBQzdCLFFBQVEsRUFBRSxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUztnQkFDaEMsS0FBSyxFQUFFLEtBQUssQ0FBQyxPQUFPO2FBQ3JCLENBQUM7UUFDSixDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0ssS0FBSyxDQUFDLGNBQWM7UUFDMUIsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLElBQUksVUFBVSxHQUFHLENBQUMsQ0FBQztRQUNuQixJQUFJLGNBQWMsR0FBRyxDQUFDLENBQUM7UUFFdkIsSUFBSSxDQUFDO1lBQ0gsTUFBTSxVQUFVLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsZUFBZSxDQUFDLENBQUM7WUFDekQsSUFBSSxDQUFDLEVBQUUsQ0FBQyxVQUFVLENBQUMsVUFBVSxDQUFDLEVBQUUsQ0FBQztnQkFDL0IsT0FBTztvQkFDTCxPQUFPLEVBQUUsSUFBSTtvQkFDYixPQUFPLEVBQUUsa0NBQWtDO29CQUMzQyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7aUJBQ2pDLENBQUM7WUFDSixDQUFDO1lBRUQsTUFBTSxVQUFVLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLENBQUMsSUFBSSxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsT0FBTyxDQUFDLGFBQWEsR0FBRyxFQUFFLEdBQUcsRUFBRSxHQUFHLEVBQUUsR0FBRyxJQUFJLENBQUMsQ0FBQztZQUNsRyxNQUFNLEtBQUssR0FBRyxFQUFFLENBQUMsV0FBVyxDQUFDLFVBQVUsQ0FBQyxDQUFDO1lBRXpDLEtBQUssTUFBTSxJQUFJLElBQUksS0FBSyxFQUFFLENBQUM7Z0JBQ3pCLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDO29CQUMzQixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLFVBQVUsRUFBRSxJQUFJLENBQUMsQ0FBQztvQkFDN0MsTUFBTSxLQUFLLEdBQUcsRUFBRSxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUMsQ0FBQztvQkFFcEMsSUFBSSxLQUFLLENBQUMsS0FBSyxDQUFDLE9BQU8sRUFBRSxHQUFHLFVBQVUsRUFBRSxDQUFDO3dCQUN2QyxVQUFVLElBQUksS0FBSyxDQUFDLElBQUksQ0FBQzt3QkFDekIsRUFBRSxDQUFDLFVBQVUsQ0FBQyxRQUFRLENBQUMsQ0FBQzt3QkFDeEIsY0FBYyxFQUFFLENBQUM7b0JBQ25CLENBQUM7Z0JBQ0gsQ0FBQztZQUNILENBQUM7WUFFRCxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxjQUFjLGNBQWMsZUFBZTtnQkFDcEQsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO2dCQUNoQyxVQUFVO2dCQUNWLGNBQWM7YUFDZixDQUFDO1FBRUosQ0FBQztRQUFDLE9BQU8sS0FBVSxFQUFFLENBQUM7WUFDcEIsT0FBTztnQkFDTCxPQUFPLEVBQUUsS0FBSztnQkFDZCxPQUFPLEVBQUUsd0JBQXdCO2dCQUNqQyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7Z0JBQ2hDLEtBQUssRUFBRSxLQUFLLENBQUMsT0FBTzthQUNyQixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNLLEtBQUssQ0FBQyxhQUFhO1FBQ3pCLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixJQUFJLFVBQVUsR0FBRyxDQUFDLENBQUM7UUFDbkIsSUFBSSxjQUFjLEdBQUcsQ0FBQyxDQUFDO1FBRXZCLElBQUksQ0FBQztZQUNILE1BQU0sU0FBUyxHQUFHO2dCQUNoQixJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxZQUFZLENBQUM7Z0JBQ2xDLElBQUksQ0FBQyxJQUFJLENBQUMsU0FBUyxFQUFFLGdCQUFnQixDQUFDO2dCQUN0QyxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxtQkFBbUIsQ0FBQzthQUMxQyxDQUFDO1lBRUYsOEJBQThCO1lBQzlCLE1BQU0sVUFBVSxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsU0FBUyxFQUFFLFlBQVksQ0FBQyxDQUFDO1lBQ3RELElBQUksRUFBRSxDQUFDLFVBQVUsQ0FBQyxVQUFVLENBQUMsRUFBRSxDQUFDO2dCQUM5QixNQUFNLFVBQVUsR0FBRyxFQUFFLENBQUMsV0FBVyxDQUFDLFVBQVUsQ0FBQyxDQUFDO2dCQUM5QyxVQUFVLENBQUMsT0FBTyxDQUFDLEdBQUcsQ0FBQyxFQUFFO29CQUN2QixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLFVBQVUsRUFBRSxHQUFHLEVBQUUsTUFBTSxDQUFDLENBQUM7b0JBQ3BELElBQUksRUFBRSxDQUFDLFVBQVUsQ0FBQyxRQUFRLENBQUMsRUFBRSxDQUFDO3dCQUM1QixTQUFTLENBQUMsSUFBSSxDQUFDLFFBQVEsQ0FBQyxDQUFDO29CQUMzQixDQUFDO2dCQUNILENBQUMsQ0FBQyxDQUFDO1lBQ0wsQ0FBQztZQUVELE1BQU0sVUFBVSxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLE1BQU0sQ0FBQyxhQUFhLEdBQUcsRUFBRSxHQUFHLEVBQUUsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLENBQUM7WUFFakcsS0FBSyxNQUFNLFFBQVEsSUFBSSxTQUFTLEVBQUUsQ0FBQztnQkFDakMsSUFBSSxFQUFFLENBQUMsVUFBVSxDQUFDLFFBQVEsQ0FBQyxFQUFFLENBQUM7b0JBQzVCLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxRQUFRLEVBQUUsVUFBVSxDQUFDLENBQUM7b0JBQy9ELFVBQVUsSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDO29CQUNoQyxjQUFjLElBQUksTUFBTSxDQUFDLGNBQWMsQ0FBQztnQkFDMUMsQ0FBQztZQUNILENBQUM7WUFFRCxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxjQUFjLGNBQWMsY0FBYztnQkFDbkQsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO2dCQUNoQyxVQUFVO2dCQUNWLGNBQWM7YUFDZixDQUFDO1FBRUosQ0FBQztRQUFDLE9BQU8sS0FBVSxFQUFFLENBQUM7WUFDcEIsT0FBTztnQkFDTCxPQUFPLEVBQUUsS0FBSztnQkFDZCxPQUFPLEVBQUUsc0JBQXNCO2dCQUMvQixRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7Z0JBQ2hDLEtBQUssRUFBRSxLQUFLLENBQUMsT0FBTzthQUNyQixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNLLEtBQUssQ0FBQyxhQUFhO1FBQ3pCLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixJQUFJLFVBQVUsR0FBRyxDQUFDLENBQUM7UUFFbkIsSUFBSSxDQUFDO1lBQ0gsTUFBTSxRQUFRLEdBQWEsRUFBRSxDQUFDO1lBRTlCLElBQUksSUFBSSxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLFdBQVcsRUFBRSxDQUFDO2dCQUMzQyxRQUFRLENBQUMsSUFBSSxDQUFDLHVCQUF1QixDQUFDLENBQUM7WUFDekMsQ0FBQztZQUVELElBQUksSUFBSSxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLFlBQVksRUFBRSxDQUFDO2dCQUM1QyxRQUFRLENBQUMsSUFBSSxDQUFDLHdCQUF3QixDQUFDLENBQUM7WUFDMUMsQ0FBQztZQUVELElBQUksSUFBSSxDQUFDLE1BQU0sQ0FBQyxPQUFPLENBQUMsTUFBTSxDQUFDLGFBQWEsRUFBRSxDQUFDO2dCQUM3QyxRQUFRLENBQUMsSUFBSSxDQUFDLHlCQUF5QixDQUFDLENBQUM7WUFDM0MsQ0FBQztZQUVELEtBQUssTUFBTSxPQUFPLElBQUksUUFBUSxFQUFFLENBQUM7Z0JBQy9CLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxPQUFPLENBQUMsQ0FBQztnQkFDbEQsSUFBSSxDQUFDLE1BQU0sQ0FBQyxPQUFPLEVBQUUsQ0FBQztvQkFDcEIsTUFBTSxJQUFJLEtBQUssQ0FBQyxrQ0FBa0MsT0FBTyxFQUFFLENBQUMsQ0FBQztnQkFDL0QsQ0FBQztZQUNILENBQUM7WUFFRCxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxZQUFZLFFBQVEsQ0FBQyxNQUFNLDBCQUEwQjtnQkFDOUQsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO2dCQUNoQyxVQUFVO2FBQ1gsQ0FBQztRQUVKLENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLE9BQU87Z0JBQ0wsT0FBTyxFQUFFLEtBQUs7Z0JBQ2QsT0FBTyxFQUFFLHVCQUF1QjtnQkFDaEMsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO2dCQUNoQyxLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87YUFDckIsQ0FBQztRQUNKLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSyxLQUFLLENBQUMsV0FBVztRQUN2QixNQUFNLFNBQVMsR0FBRyxJQUFJLENBQUMsR0FBRyxFQUFFLENBQUM7UUFDN0IsSUFBSSxVQUFVLEdBQUcsQ0FBQyxDQUFDO1FBQ25CLElBQUksY0FBYyxHQUFHLENBQUMsQ0FBQztRQUV2QixJQUFJLENBQUM7WUFDSCxLQUFLLE1BQU0sU0FBUyxJQUFJLElBQUksQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLElBQUksQ0FBQyxXQUFXLEVBQUUsQ0FBQztnQkFDN0QsSUFBSSxTQUFTLENBQUMsUUFBUSxDQUFDLEdBQUcsQ0FBQyxFQUFFLENBQUM7b0JBQzVCLHVCQUF1QjtvQkFDdkIsTUFBTSxNQUFNLEdBQUcsTUFBTSxJQUFJLENBQUMsY0FBYyxDQUFDLFVBQVUsU0FBUyxFQUFFLENBQUMsQ0FBQztvQkFDaEUsSUFBSSxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUM7d0JBQ25CLGNBQWMsRUFBRSxDQUFDO29CQUNuQixDQUFDO2dCQUNILENBQUM7cUJBQU0sSUFBSSxFQUFFLENBQUMsVUFBVSxDQUFDLFNBQVMsQ0FBQyxFQUFFLENBQUM7b0JBQ3BDLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxTQUFTLEVBQUUsQ0FBQyxDQUFDLENBQUMsQ0FBQyxrQkFBa0I7b0JBQzFFLFVBQVUsSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDO29CQUNoQyxjQUFjLElBQUksTUFBTSxDQUFDLGNBQWMsQ0FBQztnQkFDMUMsQ0FBQztZQUNILENBQUM7WUFFRCxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxjQUFjLGNBQWMsa0JBQWtCO2dCQUN2RCxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7Z0JBQ2hDLFVBQVU7Z0JBQ1YsY0FBYzthQUNmLENBQUM7UUFFSixDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixPQUFPO2dCQUNMLE9BQU8sRUFBRSxLQUFLO2dCQUNkLE9BQU8sRUFBRSxnQ0FBZ0M7Z0JBQ3pDLFFBQVEsRUFBRSxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUztnQkFDaEMsS0FBSyxFQUFFLEtBQUssQ0FBQyxPQUFPO2FBQ3JCLENBQUM7UUFDSixDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0ssS0FBSyxDQUFDLFlBQVk7UUFDeEIsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBQzdCLElBQUksVUFBVSxHQUFHLENBQUMsQ0FBQztRQUNuQixJQUFJLGNBQWMsR0FBRyxDQUFDLENBQUM7UUFFdkIsSUFBSSxDQUFDO1lBQ0gsTUFBTSxPQUFPLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxTQUFTLEVBQUUsWUFBWSxDQUFDLENBQUM7WUFDbkQsSUFBSSxDQUFDLEVBQUUsQ0FBQyxVQUFVLENBQUMsT0FBTyxDQUFDLEVBQUUsQ0FBQztnQkFDNUIsT0FBTztvQkFDTCxPQUFPLEVBQUUsSUFBSTtvQkFDYixPQUFPLEVBQUUsK0JBQStCO29CQUN4QyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7aUJBQ2pDLENBQUM7WUFDSixDQUFDO1lBRUQsTUFBTSxLQUFLLEdBQUcsRUFBRSxDQUFDLFdBQVcsQ0FBQyxPQUFPLENBQUMsQ0FBQyxNQUFNLENBQUMsSUFBSSxDQUFDLEVBQUUsQ0FBQyxJQUFJLENBQUMsUUFBUSxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUM7WUFFNUUsS0FBSyxNQUFNLElBQUksSUFBSSxLQUFLLEVBQUUsQ0FBQztnQkFDekIsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxPQUFPLEVBQUUsSUFBSSxDQUFDLENBQUM7Z0JBQzFDLE1BQU0sS0FBSyxHQUFHLEVBQUUsQ0FBQyxRQUFRLENBQUMsUUFBUSxDQUFDLENBQUM7Z0JBRXBDLElBQUksS0FBSyxDQUFDLElBQUksR0FBRyxJQUFJLEdBQUcsSUFBSSxFQUFFLENBQUMsQ0FBQyx3QkFBd0I7b0JBQ3RELE1BQU0sY0FBYyxHQUFHLEdBQUcsUUFBUSxLQUFLLENBQUM7b0JBQ3hDLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxZQUFZLFFBQVEsUUFBUSxjQUFjLEdBQUcsQ0FBQyxDQUFDO29CQUV4RixJQUFJLE1BQU0sQ0FBQyxPQUFPLEVBQUUsQ0FBQzt3QkFDbkIsTUFBTSxlQUFlLEdBQUcsRUFBRSxDQUFDLFFBQVEsQ0FBQyxjQUFjLENBQUMsQ0FBQzt3QkFDcEQsVUFBVSxJQUFJLEtBQUssQ0FBQyxJQUFJLEdBQUcsZUFBZSxDQUFDLElBQUksQ0FBQzt3QkFDaEQsRUFBRSxDQUFDLFVBQVUsQ0FBQyxRQUFRLENBQUMsQ0FBQyxDQUFDLGtCQUFrQjt3QkFDM0MsY0FBYyxFQUFFLENBQUM7b0JBQ25CLENBQUM7Z0JBQ0gsQ0FBQztZQUNILENBQUM7WUFFRCxPQUFPO2dCQUNMLE9BQU8sRUFBRSxJQUFJO2dCQUNiLE9BQU8sRUFBRSxhQUFhLGNBQWMsWUFBWTtnQkFDaEQsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO2dCQUNoQyxVQUFVO2dCQUNWLGNBQWM7YUFDZixDQUFDO1FBRUosQ0FBQztRQUFDLE9BQU8sS0FBVSxFQUFFLENBQUM7WUFDcEIsT0FBTztnQkFDTCxPQUFPLEVBQUUsS0FBSztnQkFDZCxPQUFPLEVBQUUseUJBQXlCO2dCQUNsQyxRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7Z0JBQ2hDLEtBQUssRUFBRSxLQUFLLENBQUMsT0FBTzthQUNyQixDQUFDO1FBQ0osQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNLLEtBQUssQ0FBQyxnQkFBZ0I7UUFDNUIsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLEdBQUcsRUFBRSxDQUFDO1FBRTdCLElBQUksQ0FBQztZQUNILDhEQUE4RDtZQUM5RCwrREFBK0Q7WUFFL0QsT0FBTztnQkFDTCxPQUFPLEVBQUUsSUFBSTtnQkFDYixPQUFPLEVBQUUsd0VBQXdFO2dCQUNqRixRQUFRLEVBQUUsSUFBSSxDQUFDLEdBQUcsRUFBRSxHQUFHLFNBQVM7YUFDakMsQ0FBQztRQUVKLENBQUM7UUFBQyxPQUFPLEtBQVUsRUFBRSxDQUFDO1lBQ3BCLE9BQU87Z0JBQ0wsT0FBTyxFQUFFLEtBQUs7Z0JBQ2QsT0FBTyxFQUFFLDhCQUE4QjtnQkFDdkMsUUFBUSxFQUFFLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxTQUFTO2dCQUNoQyxLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87YUFDckIsQ0FBQztRQUNKLENBQUM7SUFDSCxDQUFDO0lBRUQ7O09BRUc7SUFDSyxLQUFLLENBQUMsZ0JBQWdCO1FBQzVCLE1BQU0sU0FBUyxHQUFHLElBQUksQ0FBQyxHQUFHLEVBQUUsQ0FBQztRQUM3QixNQUFNLFFBQVEsR0FBYSxFQUFFLENBQUM7UUFFOUIsSUFBSSxDQUFDO1lBQ0gsbUJBQW1CO1lBQ25CLE1BQU0sVUFBVSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxTQUFTLENBQUMsQ0FBQztZQUN4RCxJQUFJLFVBQVUsQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDdkIsTUFBTSxTQUFTLEdBQUcsSUFBSSxDQUFDLGNBQWMsQ0FBQyxVQUFVLENBQUMsTUFBTSxDQUFDLENBQUM7Z0JBQ3pELElBQUksU0FBUyxHQUFHLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxDQUFDLGtCQUFrQixFQUFFLENBQUM7b0JBQzFELFFBQVEsQ0FBQyxJQUFJLENBQUMsb0JBQW9CLENBQUMsU0FBUyxHQUFHLEdBQUcsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsR0FBRyxDQUFDLENBQUM7Z0JBQ3JFLENBQUM7WUFDSCxDQUFDO1lBRUQscUJBQXFCO1lBQ3JCLE1BQU0sU0FBUyxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxTQUFTLENBQUMsQ0FBQztZQUN2RCxJQUFJLFNBQVMsQ0FBQyxPQUFPLEVBQUUsQ0FBQztnQkFDdEIsTUFBTSxRQUFRLEdBQUcsSUFBSSxDQUFDLGdCQUFnQixDQUFDLFNBQVMsQ0FBQyxNQUFNLENBQUMsQ0FBQztnQkFDekQsSUFBSSxRQUFRLEdBQUcsSUFBSSxDQUFDLE1BQU0sQ0FBQyxVQUFVLENBQUMsZUFBZSxFQUFFLENBQUM7b0JBQ3RELFFBQVEsQ0FBQyxJQUFJLENBQUMsc0JBQXNCLENBQUMsUUFBUSxHQUFHLEdBQUcsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxDQUFDLENBQUMsR0FBRyxDQUFDLENBQUM7Z0JBQ3RFLENBQUM7WUFDSCxDQUFDO1lBRUQsT0FBTztnQkFDTCxPQUFPLEVBQUUsSUFBSTtnQkFDYixPQUFPLEVBQUUsUUFBUSxDQUFDLE1BQU0sR0FBRyxDQUFDO29CQUMxQixDQUFDLENBQUMsc0NBQXNDLFFBQVEsQ0FBQyxNQUFNLFdBQVc7b0JBQ2xFLENBQUMsQ0FBQyxvREFBb0Q7Z0JBQ3hELFFBQVEsRUFBRSxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUztnQkFDaEMsT0FBTyxFQUFFLEVBQUUsUUFBUSxFQUFFO2FBQ3RCLENBQUM7UUFFSixDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixPQUFPO2dCQUNMLE9BQU8sRUFBRSxLQUFLO2dCQUNkLE9BQU8sRUFBRSw0QkFBNEI7Z0JBQ3JDLFFBQVEsRUFBRSxJQUFJLENBQUMsR0FBRyxFQUFFLEdBQUcsU0FBUztnQkFDaEMsS0FBSyxFQUFFLEtBQUssQ0FBQyxPQUFPO2FBQ3JCLENBQUM7UUFDSixDQUFDO0lBQ0gsQ0FBQztJQUVEOztPQUVHO0lBQ0ssS0FBSyxDQUFDLGNBQWMsQ0FBQyxPQUFlLEVBQUUsVUFBa0I7UUFDOUQsSUFBSSxVQUFVLEdBQUcsQ0FBQyxDQUFDO1FBQ25CLElBQUksY0FBYyxHQUFHLENBQUMsQ0FBQztRQUV2QixJQUFJLENBQUMsRUFBRSxDQUFDLFVBQVUsQ0FBQyxPQUFPLENBQUMsRUFBRSxDQUFDO1lBQzVCLE9BQU8sRUFBRSxVQUFVLEVBQUUsY0FBYyxFQUFFLENBQUM7UUFDeEMsQ0FBQztRQUVELE1BQU0sS0FBSyxHQUFHLEVBQUUsQ0FBQyxXQUFXLENBQUMsT0FBTyxDQUFDLENBQUM7UUFFdEMsS0FBSyxNQUFNLElBQUksSUFBSSxLQUFLLEVBQUUsQ0FBQztZQUN6QixNQUFNLFFBQVEsR0FBRyxJQUFJLENBQUMsSUFBSSxDQUFDLE9BQU8sRUFBRSxJQUFJLENBQUMsQ0FBQztZQUMxQyxNQUFNLEtBQUssR0FBRyxFQUFFLENBQUMsUUFBUSxDQUFDLFFBQVEsQ0FBQyxDQUFDO1lBRXBDLElBQUksS0FBSyxDQUFDLFdBQVcsRUFBRSxFQUFFLENBQUM7Z0JBQ3hCLE1BQU0sTUFBTSxHQUFHLE1BQU0sSUFBSSxDQUFDLGNBQWMsQ0FBQyxRQUFRLEVBQUUsVUFBVSxDQUFDLENBQUM7Z0JBQy9ELFVBQVUsSUFBSSxNQUFNLENBQUMsVUFBVSxDQUFDO2dCQUNoQyxjQUFjLElBQUksTUFBTSxDQUFDLGNBQWMsQ0FBQztnQkFFeEMsMkJBQTJCO2dCQUMzQixJQUFJLEVBQUUsQ0FBQyxXQUFXLENBQUMsUUFBUSxDQUFDLENBQUMsTUFBTSxLQUFLLENBQUMsRUFBRSxDQUFDO29CQUMxQyxFQUFFLENBQUMsU0FBUyxDQUFDLFFBQVEsQ0FBQyxDQUFDO2dCQUN6QixDQUFDO1lBQ0gsQ0FBQztpQkFBTSxJQUFJLFVBQVUsS0FBSyxDQUFDLElBQUksS0FBSyxDQUFDLEtBQUssQ0FBQyxPQUFPLEVBQUUsR0FBRyxVQUFVLEVBQUUsQ0FBQztnQkFDbEUsVUFBVSxJQUFJLEtBQUssQ0FBQyxJQUFJLENBQUM7Z0JBQ3pCLEVBQUUsQ0FBQyxVQUFVLENBQUMsUUFBUSxDQUFDLENBQUM7Z0JBQ3hCLGNBQWMsRUFBRSxDQUFDO1lBQ25CLENBQUM7UUFDSCxDQUFDO1FBRUQsT0FBTyxFQUFFLFVBQVUsRUFBRSxjQUFjLEVBQUUsQ0FBQztJQUN4QyxDQUFDO0lBRUQ7O09BRUc7SUFDSyxLQUFLLENBQUMsY0FBYyxDQUFDLE9BQWU7UUFDMUMsT0FBTyxJQUFJLE9BQU8sQ0FBQyxDQUFDLE9BQU8sRUFBRSxFQUFFOztZQUM3QixNQUFNLENBQUMsR0FBRyxFQUFFLEdBQUcsSUFBSSxDQUFDLEdBQUcsT0FBTyxDQUFDLEtBQUssQ0FBQyxHQUFHLENBQUMsQ0FBQztZQUMxQyxNQUFNLE9BQU8sR0FBRyxJQUFBLHFCQUFLLEVBQUMsR0FBRyxFQUFFLElBQUksRUFBRSxFQUFFLEtBQUssRUFBRSxNQUFNLEVBQUUsQ0FBQyxDQUFDO1lBRXBELElBQUksTUFBTSxHQUFHLEVBQUUsQ0FBQztZQUNoQixJQUFJLE1BQU0sR0FBRyxFQUFFLENBQUM7WUFFaEIsTUFBQSxPQUFPLENBQUMsTUFBTSwwQ0FBRSxFQUFFLENBQUMsTUFBTSxFQUFFLENBQUMsSUFBWSxFQUFFLEVBQUU7Z0JBQzFDLE1BQU0sSUFBSSxJQUFJLENBQUMsUUFBUSxFQUFFLENBQUM7WUFDNUIsQ0FBQyxDQUFDLENBQUM7WUFFSCxNQUFBLE9BQU8sQ0FBQyxNQUFNLDBDQUFFLEVBQUUsQ0FBQyxNQUFNLEVBQUUsQ0FBQyxJQUFZLEVBQUUsRUFBRTtnQkFDMUMsTUFBTSxJQUFJLElBQUksQ0FBQyxRQUFRLEVBQUUsQ0FBQztZQUM1QixDQUFDLENBQUMsQ0FBQztZQUVILE9BQU8sQ0FBQyxFQUFFLENBQUMsT0FBTyxFQUFFLENBQUMsS0FBSyxFQUFFLEVBQUU7Z0JBQzVCLE9BQU8sQ0FBQztvQkFDTixPQUFPLEVBQUUsS0FBSztvQkFDZCxNQUFNLEVBQUUsTUFBTTtvQkFDZCxLQUFLLEVBQUUsS0FBSyxDQUFDLE9BQU87aUJBQ3JCLENBQUMsQ0FBQztZQUNMLENBQUMsQ0FBQyxDQUFDO1lBRUgsT0FBTyxDQUFDLEVBQUUsQ0FBQyxNQUFNLEVBQUUsQ0FBQyxJQUFJLEVBQUUsRUFBRTtnQkFDMUIsT0FBTyxDQUFDO29CQUNOLE9BQU8sRUFBRSxJQUFJLEtBQUssQ0FBQztvQkFDbkIsTUFBTSxFQUFFLE1BQU07b0JBQ2QsS0FBSyxFQUFFLElBQUksS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsU0FBUztpQkFDdkMsQ0FBQyxDQUFDO1lBQ0wsQ0FBQyxDQUFDLENBQUM7UUFDTCxDQUFDLENBQUMsQ0FBQztJQUNMLENBQUM7SUFFRDs7T0FFRztJQUNLLGNBQWMsQ0FBQyxNQUFjO1FBQ25DLE1BQU0sS0FBSyxHQUFHLE1BQU0sQ0FBQyxLQUFLLENBQUMsSUFBSSxDQUFDLENBQUM7UUFDakMsSUFBSSxLQUFLLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQ3JCLE1BQU0sS0FBSyxHQUFHLEtBQUssQ0FBQyxDQUFDLENBQUMsQ0FBQyxLQUFLLENBQUMsS0FBSyxDQUFDLENBQUM7WUFDcEMsSUFBSSxLQUFLLENBQUMsTUFBTSxJQUFJLENBQUMsRUFBRSxDQUFDO2dCQUN0QixNQUFNLFlBQVksR0FBRyxLQUFLLENBQUMsQ0FBQyxDQUFDLENBQUMsT0FBTyxDQUFDLEdBQUcsRUFBRSxFQUFFLENBQUMsQ0FBQztnQkFDL0MsT0FBTyxRQUFRLENBQUMsWUFBWSxDQUFDLEdBQUcsR0FBRyxDQUFDO1lBQ3RDLENBQUM7UUFDSCxDQUFDO1FBQ0QsT0FBTyxDQUFDLENBQUM7SUFDWCxDQUFDO0lBRUQ7O09BRUc7SUFDSyxnQkFBZ0IsQ0FBQyxNQUFjO1FBQ3JDLE1BQU0sS0FBSyxHQUFHLE1BQU0sQ0FBQyxLQUFLLENBQUMsSUFBSSxDQUFDLENBQUM7UUFDakMsS0FBSyxNQUFNLElBQUksSUFBSSxLQUFLLEVBQUUsQ0FBQztZQUN6QixJQUFJLElBQUksQ0FBQyxVQUFVLENBQUMsTUFBTSxDQUFDLEVBQUUsQ0FBQztnQkFDNUIsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLEtBQUssQ0FBQyxLQUFLLENBQUMsQ0FBQztnQkFDaEMsSUFBSSxLQUFLLENBQUMsTUFBTSxJQUFJLENBQUMsRUFBRSxDQUFDO29CQUN0QixNQUFNLEtBQUssR0FBRyxRQUFRLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDLENBQUM7b0JBQ2pDLE1BQU0sSUFBSSxHQUFHLFFBQVEsQ0FBQyxLQUFLLENBQUMsQ0FBQyxDQUFDLENBQUMsQ0FBQztvQkFDaEMsT0FBTyxJQUFJLEdBQUcsS0FBSyxDQUFDO2dCQUN0QixDQUFDO1lBQ0gsQ0FBQztRQUNILENBQUM7UUFDRCxPQUFPLENBQUMsQ0FBQztJQUNYLENBQUM7SUFFRDs7T0FFRztJQUNLLFNBQVMsQ0FBQyxJQUFVO1FBQzFCLE9BQU8sSUFBSSxDQUFDLEtBQUssQ0FBQyxDQUFDLElBQUksQ0FBQyxHQUFHLEVBQUUsR0FBRyxJQUFJLENBQUMsT0FBTyxFQUFFLENBQUMsR0FBRyxDQUFDLEVBQUUsR0FBRyxFQUFFLEdBQUcsRUFBRSxHQUFHLElBQUksQ0FBQyxDQUFDLENBQUM7SUFDM0UsQ0FBQztJQUVEOztPQUVHO0lBQ0ssdUJBQXVCLENBQUMsT0FBa0Q7O1FBQ2hGLE1BQU0sZUFBZSxHQUFhLEVBQUUsQ0FBQztRQUVyQyx5QkFBeUI7UUFDekIsTUFBTSxXQUFXLEdBQUcsTUFBTSxDQUFDLE9BQU8sQ0FBQyxPQUFPLENBQUMsQ0FBQyxNQUFNLENBQUMsQ0FBQyxDQUFDLENBQUMsRUFBRSxNQUFNLENBQUMsRUFBRSxFQUFFLENBQUMsQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLENBQUM7UUFDckYsSUFBSSxXQUFXLENBQUMsTUFBTSxHQUFHLENBQUMsRUFBRSxDQUFDO1lBQzNCLGVBQWUsQ0FBQyxJQUFJLENBQUMsR0FBRyxXQUFXLENBQUMsTUFBTSxzREFBc0QsQ0FBQyxDQUFDO1FBQ3BHLENBQUM7UUFFRCxnQ0FBZ0M7UUFDaEMsTUFBTSxjQUFjLEdBQUcsT0FBTyxDQUFDLG1CQUFtQixDQUFDLENBQUM7UUFDcEQsSUFBSSxDQUFBLE1BQUEsTUFBQSxjQUFjLGFBQWQsY0FBYyx1QkFBZCxjQUFjLENBQUUsT0FBTywwQ0FBRSxRQUFRLDBDQUFFLE1BQU0sSUFBRyxDQUFDLEVBQUUsQ0FBQztZQUNsRCxlQUFlLENBQUMsSUFBSSxDQUFDLGlFQUFpRSxDQUFDLENBQUM7UUFDMUYsQ0FBQztRQUVELHlDQUF5QztRQUN6QyxNQUFNLGVBQWUsR0FBRyxNQUFNLENBQUMsTUFBTSxDQUFDLE9BQU8sQ0FBQyxDQUFDLE1BQU0sQ0FBQyxDQUFDLEdBQUcsRUFBRSxNQUFNLEVBQUUsRUFBRSxDQUNwRSxHQUFHLEdBQUcsQ0FBQyxNQUFNLENBQUMsVUFBVSxJQUFJLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FDbEMsQ0FBQztRQUVGLElBQUksZUFBZSxHQUFHLEdBQUcsR0FBRyxJQUFJLEdBQUcsSUFBSSxFQUFFLENBQUMsQ0FBQyxrQkFBa0I7WUFDM0QsZUFBZSxDQUFDLElBQUksQ0FBQyxzRUFBc0UsQ0FBQyxDQUFDO1FBQy9GLENBQUM7UUFFRCxPQUFPLGVBQWUsQ0FBQztJQUN6QixDQUFDO0lBRUQ7O09BRUc7SUFDSCxRQUFRO1FBQ04sTUFBTSxZQUFZLEdBQUcsS0FBSyxDQUFDLElBQUksQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLE1BQU0sRUFBRSxDQUFDLENBQUMsTUFBTSxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUMsQ0FBQyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBQzVFLE1BQU0sZ0JBQWdCLEdBQUcsWUFBWSxDQUFDLE1BQU0sQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxPQUFPLENBQUMsQ0FBQztRQUU3RCxPQUFPO1lBQ0wsU0FBUyxFQUFFLElBQUksQ0FBQyxTQUFTO1lBQ3pCLFVBQVUsRUFBRSxJQUFJLENBQUMsS0FBSyxDQUFDLElBQUk7WUFDM0IsWUFBWSxFQUFFLFlBQVksQ0FBQyxNQUFNO1lBQ2pDLGdCQUFnQixFQUFFLGdCQUFnQixDQUFDLE1BQU07WUFDekMsWUFBWSxFQUFFLE1BQU0sQ0FBQyxXQUFXLENBQzlCLGdCQUFnQixDQUFDLEdBQUcsQ0FBQyxDQUFDLENBQUMsRUFBRSxDQUFDLENBQUMsQ0FBQyxDQUFDLElBQUksRUFBRSxDQUFDLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FDL0M7U0FDRixDQUFDO0lBQ0osQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLG9CQUFvQixDQUFDLFNBQW9CO1FBQzdDLE1BQU0sVUFBVSxHQUFHLFNBQVMsSUFBSSxLQUFLLENBQUMsSUFBSSxDQUFDLElBQUksQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLENBQUMsQ0FBQztRQUM5RCxPQUFPLElBQUksQ0FBQyxRQUFRLENBQUMsVUFBVSxDQUFDLENBQUM7SUFDbkMsQ0FBQztDQUNGO0FBNTJCRCxzREE0MkJDO0FBRUQsZ0JBQWdCO0FBQ2hCLEtBQUssVUFBVSxJQUFJO0lBQ2pCLE1BQU0sSUFBSSxHQUFHLE9BQU8sQ0FBQyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDO0lBRW5DLElBQUksSUFBSSxDQUFDLFFBQVEsQ0FBQyxRQUFRLENBQUMsSUFBSSxJQUFJLENBQUMsUUFBUSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUM7UUFDbkQsV0FBVyxFQUFFLENBQUM7UUFDZCxPQUFPO0lBQ1QsQ0FBQztJQUVELE1BQU0sV0FBVyxHQUFHLElBQUkscUJBQXFCLEVBQUUsQ0FBQztJQUNoRCxNQUFNLE1BQU0sR0FBRyxJQUFJLENBQUMsQ0FBQyxDQUFDLElBQUksT0FBTyxDQUFDO0lBRWxDLElBQUksQ0FBQztRQUNILFFBQVEsTUFBTSxFQUFFLENBQUM7WUFDZixLQUFLLE9BQU87Z0JBQ1YsV0FBVyxDQUFDLEtBQUssRUFBRSxDQUFDO2dCQUVwQixpQ0FBaUM7Z0JBQ2pDLE9BQU8sQ0FBQyxFQUFFLENBQUMsUUFBUSxFQUFFLEdBQUcsRUFBRTtvQkFDeEIsT0FBTyxDQUFDLEdBQUcsQ0FBQyx5Q0FBeUMsQ0FBQyxDQUFDO29CQUN2RCxXQUFXLENBQUMsSUFBSSxFQUFFLENBQUM7b0JBQ25CLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7Z0JBQ2xCLENBQUMsQ0FBQyxDQUFDO2dCQUVILHFCQUFxQjtnQkFDckIsTUFBTSxJQUFJLE9BQU8sQ0FBQyxHQUFHLEVBQUUsR0FBRSxDQUFDLENBQUMsQ0FBQztnQkFDNUIsTUFBTTtZQUVSLEtBQUssS0FBSztnQkFDUixNQUFNLFNBQVMsR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsQ0FBQyxDQUFDO2dCQUNoQyxNQUFNLE1BQU0sR0FBRyxNQUFNLFdBQVcsQ0FBQyxvQkFBb0IsQ0FBQyxTQUFTLENBQUMsTUFBTSxHQUFHLENBQUMsQ0FBQyxDQUFDLENBQUMsU0FBUyxDQUFDLENBQUMsQ0FBQyxTQUFTLENBQUMsQ0FBQztnQkFDcEcsT0FBTyxDQUFDLEdBQUcsQ0FBQyxJQUFJLENBQUMsU0FBUyxDQUFDLE1BQU0sRUFBRSxJQUFJLEVBQUUsQ0FBQyxDQUFDLENBQUMsQ0FBQztnQkFDN0MsTUFBTTtZQUVSLEtBQUssT0FBTztnQkFDVixNQUFNLEtBQUssR0FBRyxXQUFXLENBQUMsUUFBUSxFQUFFLENBQUM7Z0JBQ3JDLE9BQU8sQ0FBQyxHQUFHLENBQUMsSUFBSSxDQUFDLFNBQVMsQ0FBQyxLQUFLLEVBQUUsSUFBSSxFQUFFLENBQUMsQ0FBQyxDQUFDLENBQUM7Z0JBQzVDLE1BQU07WUFFUjtnQkFDRSxPQUFPLENBQUMsS0FBSyxDQUFDLG1CQUFtQixNQUFNLEVBQUUsQ0FBQyxDQUFDO2dCQUMzQyxXQUFXLEVBQUUsQ0FBQztnQkFDZCxPQUFPLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDO1FBQ3BCLENBQUM7SUFFSCxDQUFDO0lBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztRQUNwQixPQUFPLENBQUMsS0FBSyxDQUFDLFlBQVksS0FBSyxDQUFDLE9BQU8sRUFBRSxDQUFDLENBQUM7UUFDM0MsT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDLENBQUMsQ0FBQztJQUNsQixDQUFDO0FBQ0gsQ0FBQztBQUVELFNBQVMsV0FBVztJQUNsQixPQUFPLENBQUMsR0FBRyxDQUFDOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztDQXNDYixDQUFDLENBQUM7QUFDSCxDQUFDO0FBRUQsSUFBSSxPQUFPLENBQUMsSUFBSSxLQUFLLE1BQU0sRUFBRSxDQUFDO0lBQzVCLElBQUksRUFBRSxDQUFDLEtBQUssQ0FBQyxDQUFDLEtBQUssRUFBRSxFQUFFO1FBQ3JCLE9BQU8sQ0FBQyxLQUFLLENBQUMsZ0JBQWdCLEVBQUUsS0FBSyxDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBQy9DLE9BQU8sQ0FBQyxJQUFJLENBQUMsQ0FBQyxDQUFDLENBQUM7SUFDbEIsQ0FBQyxDQUFDLENBQUM7QUFDTCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiIyEvdXNyL2Jpbi9lbnYgdHMtbm9kZVxuXG4vKipcbiAqIE1haW50ZW5hbmNlIEF1dG9tYXRpb24gU3lzdGVtXG4gKiBQcm92aWRlcyBhdXRvbWF0ZWQgY2xlYW51cCwgbWFpbnRlbmFuY2UsIGFuZCBvcHRpbWl6YXRpb24gdGFza3NcbiAqL1xuXG5pbXBvcnQgKiBhcyBmcyBmcm9tICdmcyc7XG5pbXBvcnQgKiBhcyBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IHsgc3Bhd24gfSBmcm9tICdjaGlsZF9wcm9jZXNzJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuXG5jb25zdCBsb2dnZXIgPSBjcmVhdGVMb2dnZXIoJ21haW50ZW5hbmNlLWF1dG9tYXRpb24nKTtcblxuaW50ZXJmYWNlIE1haW50ZW5hbmNlQ29uZmlnIHtcbiAgZW5hYmxlZDogYm9vbGVhbjtcbiAgc2NoZWR1bGU6IHtcbiAgICBkYWlseTogc3RyaW5nW107XG4gICAgd2Vla2x5OiBzdHJpbmdbXTtcbiAgICBtb250aGx5OiBzdHJpbmdbXTtcbiAgfTtcbiAgY2xlYW51cDoge1xuICAgIGxvZ3M6IHtcbiAgICAgIGVuYWJsZWQ6IGJvb2xlYW47XG4gICAgICByZXRlbnRpb25EYXlzOiBudW1iZXI7XG4gICAgICBtYXhTaXplTUI6IG51bWJlcjtcbiAgICB9O1xuICAgIG1ldHJpY3M6IHtcbiAgICAgIGVuYWJsZWQ6IGJvb2xlYW47XG4gICAgICByZXRlbnRpb25EYXlzOiBudW1iZXI7XG4gICAgfTtcbiAgICBidWlsZHM6IHtcbiAgICAgIGVuYWJsZWQ6IGJvb2xlYW47XG4gICAgICByZXRlbnRpb25EYXlzOiBudW1iZXI7XG4gICAgfTtcbiAgICBkb2NrZXI6IHtcbiAgICAgIGVuYWJsZWQ6IGJvb2xlYW47XG4gICAgICBjbGVhbkltYWdlczogYm9vbGVhbjtcbiAgICAgIGNsZWFuVm9sdW1lczogYm9vbGVhbjtcbiAgICAgIGNsZWFuTmV0d29ya3M6IGJvb2xlYW47XG4gICAgfTtcbiAgICB0ZW1wOiB7XG4gICAgICBlbmFibGVkOiBib29sZWFuO1xuICAgICAgZGlyZWN0b3JpZXM6IHN0cmluZ1tdO1xuICAgIH07XG4gIH07XG4gIG9wdGltaXphdGlvbjoge1xuICAgIGVuYWJsZWQ6IGJvb2xlYW47XG4gICAgY29tcHJlc3NMb2dzOiBib29sZWFuO1xuICAgIG9wdGltaXplSW1hZ2VzOiBib29sZWFuO1xuICAgIGRlZnJhZ21lbnREYXRhYmFzZTogYm9vbGVhbjtcbiAgfTtcbiAgbW9uaXRvcmluZzoge1xuICAgIGVuYWJsZWQ6IGJvb2xlYW47XG4gICAgZGlza1NwYWNlVGhyZXNob2xkOiBudW1iZXI7XG4gICAgbWVtb3J5VGhyZXNob2xkOiBudW1iZXI7XG4gIH07XG59XG5cbmludGVyZmFjZSBNYWludGVuYW5jZVRhc2sge1xuICBuYW1lOiBzdHJpbmc7XG4gIGRlc2NyaXB0aW9uOiBzdHJpbmc7XG4gIGNhdGVnb3J5OiAnY2xlYW51cCcgfCAnb3B0aW1pemF0aW9uJyB8ICdtb25pdG9yaW5nJyB8ICdiYWNrdXAnO1xuICBmcmVxdWVuY3k6ICdkYWlseScgfCAnd2Vla2x5JyB8ICdtb250aGx5JyB8ICdtYW51YWwnO1xuICBlbmFibGVkOiBib29sZWFuO1xuICBsYXN0UnVuPzogRGF0ZTtcbiAgbmV4dFJ1bj86IERhdGU7XG4gIGV4ZWN1dGU6ICgpID0+IFByb21pc2U8TWFpbnRlbmFuY2VSZXN1bHQ+O1xufVxuXG5pbnRlcmZhY2UgTWFpbnRlbmFuY2VSZXN1bHQge1xuICBzdWNjZXNzOiBib29sZWFuO1xuICBtZXNzYWdlOiBzdHJpbmc7XG4gIGRldGFpbHM/OiBhbnk7XG4gIGR1cmF0aW9uOiBudW1iZXI7XG4gIGJ5dGVzRnJlZWQ/OiBudW1iZXI7XG4gIGZpbGVzUHJvY2Vzc2VkPzogbnVtYmVyO1xuICBlcnJvcj86IHN0cmluZztcbn1cblxuaW50ZXJmYWNlIE1haW50ZW5hbmNlUmVwb3J0IHtcbiAgdGltZXN0YW1wOiBEYXRlO1xuICB0YXNrc1J1bjogbnVtYmVyO1xuICB0YXNrc1N1Y2Nlc3NmdWw6IG51bWJlcjtcbiAgdGFza3NGYWlsZWQ6IG51bWJlcjtcbiAgdG90YWxEdXJhdGlvbjogbnVtYmVyO1xuICB0b3RhbEJ5dGVzRnJlZWQ6IG51bWJlcjtcbiAgcmVzdWx0czogeyBbdGFza05hbWU6IHN0cmluZ106IE1haW50ZW5hbmNlUmVzdWx0IH07XG4gIHJlY29tbWVuZGF0aW9uczogc3RyaW5nW107XG59XG5cbmV4cG9ydCBjbGFzcyBNYWludGVuYW5jZUF1dG9tYXRpb24ge1xuICBwcml2YXRlIGNvbmZpZzogTWFpbnRlbmFuY2VDb25maWc7XG4gIHByaXZhdGUgYXBwQ29uZmlnID0gY29uZmlnTWFuYWdlci5sb2FkQ29uZmlnKCk7XG4gIHByaXZhdGUgdGFza3M6IE1hcDxzdHJpbmcsIE1haW50ZW5hbmNlVGFzaz4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgaXNSdW5uaW5nID0gZmFsc2U7XG4gIHByaXZhdGUgc2NoZWR1bGVySW50ZXJ2YWw/OiBOb2RlSlMuVGltZW91dDtcblxuICBjb25zdHJ1Y3Rvcihjb25maWc/OiBQYXJ0aWFsPE1haW50ZW5hbmNlQ29uZmlnPikge1xuICAgIHRoaXMuY29uZmlnID0ge1xuICAgICAgZW5hYmxlZDogdHJ1ZSxcbiAgICAgIHNjaGVkdWxlOiB7XG4gICAgICAgIGRhaWx5OiBbJ2NsZWFudXAtbG9ncycsICdjbGVhbnVwLXRlbXAnLCAnbW9uaXRvci1yZXNvdXJjZXMnXSxcbiAgICAgICAgd2Vla2x5OiBbJ2NsZWFudXAtbWV0cmljcycsICdjbGVhbnVwLWJ1aWxkcycsICdvcHRpbWl6ZS1sb2dzJ10sXG4gICAgICAgIG1vbnRobHk6IFsnY2xlYW51cC1kb2NrZXInLCAnb3B0aW1pemUtZGF0YWJhc2UnXVxuICAgICAgfSxcbiAgICAgIGNsZWFudXA6IHtcbiAgICAgICAgbG9nczoge1xuICAgICAgICAgIGVuYWJsZWQ6IHRydWUsXG4gICAgICAgICAgcmV0ZW50aW9uRGF5czogNyxcbiAgICAgICAgICBtYXhTaXplTUI6IDEwMFxuICAgICAgICB9LFxuICAgICAgICBtZXRyaWNzOiB7XG4gICAgICAgICAgZW5hYmxlZDogdHJ1ZSxcbiAgICAgICAgICByZXRlbnRpb25EYXlzOiAzMFxuICAgICAgICB9LFxuICAgICAgICBidWlsZHM6IHtcbiAgICAgICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgICAgIHJldGVudGlvbkRheXM6IDNcbiAgICAgICAgfSxcbiAgICAgICAgZG9ja2VyOiB7XG4gICAgICAgICAgZW5hYmxlZDogdHJ1ZSxcbiAgICAgICAgICBjbGVhbkltYWdlczogdHJ1ZSxcbiAgICAgICAgICBjbGVhblZvbHVtZXM6IGZhbHNlLFxuICAgICAgICAgIGNsZWFuTmV0d29ya3M6IHRydWVcbiAgICAgICAgfSxcbiAgICAgICAgdGVtcDoge1xuICAgICAgICAgIGVuYWJsZWQ6IHRydWUsXG4gICAgICAgICAgZGlyZWN0b3JpZXM6IFtcbiAgICAgICAgICAgIHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLi90ZW1wJyksXG4gICAgICAgICAgICBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vLnRtcCcpLFxuICAgICAgICAgICAgJy90bXAvc2FtLSonLFxuICAgICAgICAgICAgJy90bXAvZG9ja2VyLSonXG4gICAgICAgICAgXVxuICAgICAgICB9XG4gICAgICB9LFxuICAgICAgb3B0aW1pemF0aW9uOiB7XG4gICAgICAgIGVuYWJsZWQ6IHRydWUsXG4gICAgICAgIGNvbXByZXNzTG9nczogdHJ1ZSxcbiAgICAgICAgb3B0aW1pemVJbWFnZXM6IGZhbHNlLFxuICAgICAgICBkZWZyYWdtZW50RGF0YWJhc2U6IGZhbHNlXG4gICAgICB9LFxuICAgICAgbW9uaXRvcmluZzoge1xuICAgICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgICBkaXNrU3BhY2VUaHJlc2hvbGQ6IDAuOSwgLy8gOTAlXG4gICAgICAgIG1lbW9yeVRocmVzaG9sZDogMC44IC8vIDgwJVxuICAgICAgfSxcbiAgICAgIC4uLmNvbmZpZ1xuICAgIH07XG5cbiAgICB0aGlzLmluaXRpYWxpemVUYXNrcygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEluaXRpYWxpemUgbWFpbnRlbmFuY2UgdGFza3NcbiAgICovXG4gIHByaXZhdGUgaW5pdGlhbGl6ZVRhc2tzKCk6IHZvaWQge1xuICAgIGNvbnN0IHRhc2tzOiBNYWludGVuYW5jZVRhc2tbXSA9IFtcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ2NsZWFudXAtbG9ncycsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnQ2xlYW4gdXAgb2xkIGxvZyBmaWxlcycsXG4gICAgICAgIGNhdGVnb3J5OiAnY2xlYW51cCcsXG4gICAgICAgIGZyZXF1ZW5jeTogJ2RhaWx5JyxcbiAgICAgICAgZW5hYmxlZDogdGhpcy5jb25maWcuY2xlYW51cC5sb2dzLmVuYWJsZWQsXG4gICAgICAgIGV4ZWN1dGU6ICgpID0+IHRoaXMuY2xlYW51cExvZ3MoKVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ2NsZWFudXAtbWV0cmljcycsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnQ2xlYW4gdXAgb2xkIG1ldHJpYyBmaWxlcycsXG4gICAgICAgIGNhdGVnb3J5OiAnY2xlYW51cCcsXG4gICAgICAgIGZyZXF1ZW5jeTogJ3dlZWtseScsXG4gICAgICAgIGVuYWJsZWQ6IHRoaXMuY29uZmlnLmNsZWFudXAubWV0cmljcy5lbmFibGVkLFxuICAgICAgICBleGVjdXRlOiAoKSA9PiB0aGlzLmNsZWFudXBNZXRyaWNzKClcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdjbGVhbnVwLWJ1aWxkcycsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnQ2xlYW4gdXAgb2xkIGJ1aWxkIGFydGlmYWN0cycsXG4gICAgICAgIGNhdGVnb3J5OiAnY2xlYW51cCcsXG4gICAgICAgIGZyZXF1ZW5jeTogJ3dlZWtseScsXG4gICAgICAgIGVuYWJsZWQ6IHRoaXMuY29uZmlnLmNsZWFudXAuYnVpbGRzLmVuYWJsZWQsXG4gICAgICAgIGV4ZWN1dGU6ICgpID0+IHRoaXMuY2xlYW51cEJ1aWxkcygpXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBuYW1lOiAnY2xlYW51cC1kb2NrZXInLFxuICAgICAgICBkZXNjcmlwdGlvbjogJ0NsZWFuIHVwIERvY2tlciByZXNvdXJjZXMnLFxuICAgICAgICBjYXRlZ29yeTogJ2NsZWFudXAnLFxuICAgICAgICBmcmVxdWVuY3k6ICdtb250aGx5JyxcbiAgICAgICAgZW5hYmxlZDogdGhpcy5jb25maWcuY2xlYW51cC5kb2NrZXIuZW5hYmxlZCxcbiAgICAgICAgZXhlY3V0ZTogKCkgPT4gdGhpcy5jbGVhbnVwRG9ja2VyKClcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdjbGVhbnVwLXRlbXAnLFxuICAgICAgICBkZXNjcmlwdGlvbjogJ0NsZWFuIHVwIHRlbXBvcmFyeSBmaWxlcycsXG4gICAgICAgIGNhdGVnb3J5OiAnY2xlYW51cCcsXG4gICAgICAgIGZyZXF1ZW5jeTogJ2RhaWx5JyxcbiAgICAgICAgZW5hYmxlZDogdGhpcy5jb25maWcuY2xlYW51cC50ZW1wLmVuYWJsZWQsXG4gICAgICAgIGV4ZWN1dGU6ICgpID0+IHRoaXMuY2xlYW51cFRlbXAoKVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ29wdGltaXplLWxvZ3MnLFxuICAgICAgICBkZXNjcmlwdGlvbjogJ0NvbXByZXNzIGFuZCBvcHRpbWl6ZSBsb2cgZmlsZXMnLFxuICAgICAgICBjYXRlZ29yeTogJ29wdGltaXphdGlvbicsXG4gICAgICAgIGZyZXF1ZW5jeTogJ3dlZWtseScsXG4gICAgICAgIGVuYWJsZWQ6IHRoaXMuY29uZmlnLm9wdGltaXphdGlvbi5lbmFibGVkICYmIHRoaXMuY29uZmlnLm9wdGltaXphdGlvbi5jb21wcmVzc0xvZ3MsXG4gICAgICAgIGV4ZWN1dGU6ICgpID0+IHRoaXMub3B0aW1pemVMb2dzKClcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIG5hbWU6ICdvcHRpbWl6ZS1kYXRhYmFzZScsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnT3B0aW1pemUgZGF0YWJhc2UgcGVyZm9ybWFuY2UnLFxuICAgICAgICBjYXRlZ29yeTogJ29wdGltaXphdGlvbicsXG4gICAgICAgIGZyZXF1ZW5jeTogJ21vbnRobHknLFxuICAgICAgICBlbmFibGVkOiB0aGlzLmNvbmZpZy5vcHRpbWl6YXRpb24uZW5hYmxlZCAmJiB0aGlzLmNvbmZpZy5vcHRpbWl6YXRpb24uZGVmcmFnbWVudERhdGFiYXNlLFxuICAgICAgICBleGVjdXRlOiAoKSA9PiB0aGlzLm9wdGltaXplRGF0YWJhc2UoKVxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgbmFtZTogJ21vbml0b3ItcmVzb3VyY2VzJyxcbiAgICAgICAgZGVzY3JpcHRpb246ICdNb25pdG9yIHN5c3RlbSByZXNvdXJjZXMnLFxuICAgICAgICBjYXRlZ29yeTogJ21vbml0b3JpbmcnLFxuICAgICAgICBmcmVxdWVuY3k6ICdkYWlseScsXG4gICAgICAgIGVuYWJsZWQ6IHRoaXMuY29uZmlnLm1vbml0b3JpbmcuZW5hYmxlZCxcbiAgICAgICAgZXhlY3V0ZTogKCkgPT4gdGhpcy5tb25pdG9yUmVzb3VyY2VzKClcbiAgICAgIH1cbiAgICBdO1xuXG4gICAgdGFza3MuZm9yRWFjaCh0YXNrID0+IHtcbiAgICAgIHRoaXMudGFza3Muc2V0KHRhc2submFtZSwgdGFzayk7XG4gICAgfSk7XG5cbiAgICBsb2dnZXIuaW5mbygnTWFpbnRlbmFuY2UgdGFza3MgaW5pdGlhbGl6ZWQnLCB7XG4gICAgICB0b3RhbFRhc2tzOiB0YXNrcy5sZW5ndGgsXG4gICAgICBlbmFibGVkVGFza3M6IHRhc2tzLmZpbHRlcih0ID0+IHQuZW5hYmxlZCkubGVuZ3RoXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgbWFpbnRlbmFuY2UgYXV0b21hdGlvblxuICAgKi9cbiAgc3RhcnQoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuaXNSdW5uaW5nKSB7XG4gICAgICBsb2dnZXIud2FybignTWFpbnRlbmFuY2UgYXV0b21hdGlvbiBpcyBhbHJlYWR5IHJ1bm5pbmcnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAoIXRoaXMuY29uZmlnLmVuYWJsZWQpIHtcbiAgICAgIGxvZ2dlci5pbmZvKCdNYWludGVuYW5jZSBhdXRvbWF0aW9uIGlzIGRpc2FibGVkJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbG9nZ2VyLmluZm8oJ1N0YXJ0aW5nIG1haW50ZW5hbmNlIGF1dG9tYXRpb24nKTtcblxuICAgIHRoaXMuaXNSdW5uaW5nID0gdHJ1ZTtcblxuICAgIC8vIFJ1biBzY2hlZHVsZXIgZXZlcnkgaG91clxuICAgIHRoaXMuc2NoZWR1bGVySW50ZXJ2YWwgPSBzZXRJbnRlcnZhbCgoKSA9PiB7XG4gICAgICB0aGlzLnJ1blNjaGVkdWxlZFRhc2tzKCkuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgICBsb2dnZXIuZXJyb3IoJ0Vycm9yIHJ1bm5pbmcgc2NoZWR1bGVkIHRhc2tzJywge30sIGVycm9yKTtcbiAgICAgIH0pO1xuICAgIH0sIDYwICogNjAgKiAxMDAwKTsgLy8gRXZlcnkgaG91clxuXG4gICAgLy8gUnVuIGluaXRpYWwgY2hlY2tcbiAgICB0aGlzLnJ1blNjaGVkdWxlZFRhc2tzKCkuY2F0Y2goZXJyb3IgPT4ge1xuICAgICAgbG9nZ2VyLmVycm9yKCdFcnJvciBpbiBpbml0aWFsIHNjaGVkdWxlZCB0YXNrcyBydW4nLCB7fSwgZXJyb3IpO1xuICAgIH0pO1xuXG4gICAgY29uc29sZS5sb2coJ/CflKcgTWFpbnRlbmFuY2UgYXV0b21hdGlvbiBzdGFydGVkJyk7XG4gIH1cblxuICAvKipcbiAgICogU3RvcCBtYWludGVuYW5jZSBhdXRvbWF0aW9uXG4gICAqL1xuICBzdG9wKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5pc1J1bm5pbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBsb2dnZXIuaW5mbygnU3RvcHBpbmcgbWFpbnRlbmFuY2UgYXV0b21hdGlvbicpO1xuXG4gICAgdGhpcy5pc1J1bm5pbmcgPSBmYWxzZTtcblxuICAgIGlmICh0aGlzLnNjaGVkdWxlckludGVydmFsKSB7XG4gICAgICBjbGVhckludGVydmFsKHRoaXMuc2NoZWR1bGVySW50ZXJ2YWwpO1xuICAgICAgdGhpcy5zY2hlZHVsZXJJbnRlcnZhbCA9IHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICBjb25zb2xlLmxvZygn8J+UpyBNYWludGVuYW5jZSBhdXRvbWF0aW9uIHN0b3BwZWQnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSdW4gc2NoZWR1bGVkIHRhc2tzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIHJ1blNjaGVkdWxlZFRhc2tzKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IG5vdyA9IG5ldyBEYXRlKCk7XG4gICAgY29uc3QgdGFza3NUb1J1bjogTWFpbnRlbmFuY2VUYXNrW10gPSBbXTtcblxuICAgIC8vIENoZWNrIGRhaWx5IHRhc2tzXG4gICAgaWYgKG5vdy5nZXRIb3VycygpID09PSAyKSB7IC8vIFJ1biBhdCAyIEFNXG4gICAgICBjb25zdCBkYWlseVRhc2tzID0gdGhpcy5jb25maWcuc2NoZWR1bGUuZGFpbHlcbiAgICAgICAgLm1hcChuYW1lID0+IHRoaXMudGFza3MuZ2V0KG5hbWUpKVxuICAgICAgICAuZmlsdGVyKCh0YXNrKTogdGFzayBpcyBNYWludGVuYW5jZVRhc2sgPT4gdGFzayAhPT0gdW5kZWZpbmVkICYmIHRhc2suZW5hYmxlZCk7XG4gICAgICBcbiAgICAgIHRhc2tzVG9SdW4ucHVzaCguLi5kYWlseVRhc2tzLmZpbHRlcih0YXNrID0+IFxuICAgICAgICAhdGFzay5sYXN0UnVuIHx8IHRoaXMuZGF5c1NpbmNlKHRhc2subGFzdFJ1bikgPj0gMVxuICAgICAgKSk7XG4gICAgfVxuXG4gICAgLy8gQ2hlY2sgd2Vla2x5IHRhc2tzXG4gICAgaWYgKG5vdy5nZXREYXkoKSA9PT0gMCAmJiBub3cuZ2V0SG91cnMoKSA9PT0gMykgeyAvLyBTdW5kYXkgYXQgMyBBTVxuICAgICAgY29uc3Qgd2Vla2x5VGFza3MgPSB0aGlzLmNvbmZpZy5zY2hlZHVsZS53ZWVrbHlcbiAgICAgICAgLm1hcChuYW1lID0+IHRoaXMudGFza3MuZ2V0KG5hbWUpKVxuICAgICAgICAuZmlsdGVyKCh0YXNrKTogdGFzayBpcyBNYWludGVuYW5jZVRhc2sgPT4gdGFzayAhPT0gdW5kZWZpbmVkICYmIHRhc2suZW5hYmxlZCk7XG4gICAgICBcbiAgICAgIHRhc2tzVG9SdW4ucHVzaCguLi53ZWVrbHlUYXNrcy5maWx0ZXIodGFzayA9PiBcbiAgICAgICAgIXRhc2subGFzdFJ1biB8fCB0aGlzLmRheXNTaW5jZSh0YXNrLmxhc3RSdW4pID49IDdcbiAgICAgICkpO1xuICAgIH1cblxuICAgIC8vIENoZWNrIG1vbnRobHkgdGFza3NcbiAgICBpZiAobm93LmdldERhdGUoKSA9PT0gMSAmJiBub3cuZ2V0SG91cnMoKSA9PT0gNCkgeyAvLyBGaXJzdCBkYXkgb2YgbW9udGggYXQgNCBBTVxuICAgICAgY29uc3QgbW9udGhseVRhc2tzID0gdGhpcy5jb25maWcuc2NoZWR1bGUubW9udGhseVxuICAgICAgICAubWFwKG5hbWUgPT4gdGhpcy50YXNrcy5nZXQobmFtZSkpXG4gICAgICAgIC5maWx0ZXIoKHRhc2spOiB0YXNrIGlzIE1haW50ZW5hbmNlVGFzayA9PiB0YXNrICE9PSB1bmRlZmluZWQgJiYgdGFzay5lbmFibGVkKTtcbiAgICAgIFxuICAgICAgdGFza3NUb1J1bi5wdXNoKC4uLm1vbnRobHlUYXNrcy5maWx0ZXIodGFzayA9PiBcbiAgICAgICAgIXRhc2subGFzdFJ1biB8fCB0aGlzLmRheXNTaW5jZSh0YXNrLmxhc3RSdW4pID49IDMwXG4gICAgICApKTtcbiAgICB9XG5cbiAgICBpZiAodGFza3NUb1J1bi5sZW5ndGggPiAwKSB7XG4gICAgICBsb2dnZXIuaW5mbyhgUnVubmluZyAke3Rhc2tzVG9SdW4ubGVuZ3RofSBzY2hlZHVsZWQgbWFpbnRlbmFuY2UgdGFza3NgKTtcbiAgICAgIGF3YWl0IHRoaXMucnVuVGFza3ModGFza3NUb1J1bi5tYXAodCA9PiB0Lm5hbWUpKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUnVuIHNwZWNpZmljIG1haW50ZW5hbmNlIHRhc2tzXG4gICAqL1xuICBhc3luYyBydW5UYXNrcyh0YXNrTmFtZXM6IHN0cmluZ1tdKTogUHJvbWlzZTxNYWludGVuYW5jZVJlcG9ydD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgY29uc3QgcmVzdWx0czogeyBbdGFza05hbWU6IHN0cmluZ106IE1haW50ZW5hbmNlUmVzdWx0IH0gPSB7fTtcbiAgICBsZXQgdG90YWxCeXRlc0ZyZWVkID0gMDtcbiAgICBsZXQgdGFza3NTdWNjZXNzZnVsID0gMDtcbiAgICBsZXQgdGFza3NGYWlsZWQgPSAwO1xuXG4gICAgbG9nZ2VyLmluZm8oJ1J1bm5pbmcgbWFpbnRlbmFuY2UgdGFza3MnLCB7IHRhc2tzOiB0YXNrTmFtZXMgfSk7XG5cbiAgICBmb3IgKGNvbnN0IHRhc2tOYW1lIG9mIHRhc2tOYW1lcykge1xuICAgICAgY29uc3QgdGFzayA9IHRoaXMudGFza3MuZ2V0KHRhc2tOYW1lKTtcbiAgICAgIGlmICghdGFzaykge1xuICAgICAgICBsb2dnZXIud2FybihgVGFzayBub3QgZm91bmQ6ICR7dGFza05hbWV9YCk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoIXRhc2suZW5hYmxlZCkge1xuICAgICAgICBsb2dnZXIuaW5mbyhgVGFzayBkaXNhYmxlZDogJHt0YXNrTmFtZX1gKTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIHRyeSB7XG4gICAgICAgIGxvZ2dlci5pbmZvKGBSdW5uaW5nIHRhc2s6ICR7dGFza05hbWV9YCk7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRhc2suZXhlY3V0ZSgpO1xuICAgICAgICBcbiAgICAgICAgcmVzdWx0c1t0YXNrTmFtZV0gPSByZXN1bHQ7XG4gICAgICAgIHRhc2subGFzdFJ1biA9IG5ldyBEYXRlKCk7XG4gICAgICAgIFxuICAgICAgICBpZiAocmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgICB0YXNrc1N1Y2Nlc3NmdWwrKztcbiAgICAgICAgICBpZiAocmVzdWx0LmJ5dGVzRnJlZWQpIHtcbiAgICAgICAgICAgIHRvdGFsQnl0ZXNGcmVlZCArPSByZXN1bHQuYnl0ZXNGcmVlZDtcbiAgICAgICAgICB9XG4gICAgICAgICAgbG9nZ2VyLmluZm8oYFRhc2sgY29tcGxldGVkOiAke3Rhc2tOYW1lfWAsIHtcbiAgICAgICAgICAgIGR1cmF0aW9uOiByZXN1bHQuZHVyYXRpb24sXG4gICAgICAgICAgICBieXRlc0ZyZWVkOiByZXN1bHQuYnl0ZXNGcmVlZFxuICAgICAgICAgIH0pO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHRhc2tzRmFpbGVkKys7XG4gICAgICAgICAgbG9nZ2VyLmVycm9yKGBUYXNrIGZhaWxlZDogJHt0YXNrTmFtZX1gLCB7IGVycm9yOiByZXN1bHQuZXJyb3IgfSk7XG4gICAgICAgIH1cblxuICAgICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgICB0YXNrc0ZhaWxlZCsrO1xuICAgICAgICByZXN1bHRzW3Rhc2tOYW1lXSA9IHtcbiAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICBtZXNzYWdlOiAnVGFzayBleGVjdXRpb24gZmFpbGVkJyxcbiAgICAgICAgICBkdXJhdGlvbjogRGF0ZS5ub3coKSAtIHN0YXJ0VGltZSxcbiAgICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgICB9O1xuICAgICAgICBsb2dnZXIuZXJyb3IoYFRhc2sgZXJyb3I6ICR7dGFza05hbWV9YCwge30sIGVycm9yKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCB0b3RhbER1cmF0aW9uID0gRGF0ZS5ub3coKSAtIHN0YXJ0VGltZTtcbiAgICBjb25zdCByZWNvbW1lbmRhdGlvbnMgPSB0aGlzLmdlbmVyYXRlUmVjb21tZW5kYXRpb25zKHJlc3VsdHMpO1xuXG4gICAgY29uc3QgcmVwb3J0OiBNYWludGVuYW5jZVJlcG9ydCA9IHtcbiAgICAgIHRpbWVzdGFtcDogbmV3IERhdGUoKSxcbiAgICAgIHRhc2tzUnVuOiB0YXNrTmFtZXMubGVuZ3RoLFxuICAgICAgdGFza3NTdWNjZXNzZnVsLFxuICAgICAgdGFza3NGYWlsZWQsXG4gICAgICB0b3RhbER1cmF0aW9uLFxuICAgICAgdG90YWxCeXRlc0ZyZWVkLFxuICAgICAgcmVzdWx0cyxcbiAgICAgIHJlY29tbWVuZGF0aW9uc1xuICAgIH07XG5cbiAgICBsb2dnZXIuaW5mbygnTWFpbnRlbmFuY2UgdGFza3MgY29tcGxldGVkJywge1xuICAgICAgdGFza3NSdW46IHRhc2tOYW1lcy5sZW5ndGgsXG4gICAgICBzdWNjZXNzZnVsOiB0YXNrc1N1Y2Nlc3NmdWwsXG4gICAgICBmYWlsZWQ6IHRhc2tzRmFpbGVkLFxuICAgICAgZHVyYXRpb246IHRvdGFsRHVyYXRpb24sXG4gICAgICBieXRlc0ZyZWVkOiB0b3RhbEJ5dGVzRnJlZWRcbiAgICB9KTtcblxuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW4gdXAgbG9nIGZpbGVzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGNsZWFudXBMb2dzKCk6IFByb21pc2U8TWFpbnRlbmFuY2VSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxldCBieXRlc0ZyZWVkID0gMDtcbiAgICBsZXQgZmlsZXNQcm9jZXNzZWQgPSAwO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGxvZ3NEaXIgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vbG9ncycpO1xuICAgICAgaWYgKCFmcy5leGlzdHNTeW5jKGxvZ3NEaXIpKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgICBtZXNzYWdlOiAnTG9ncyBkaXJlY3RvcnkgZG9lcyBub3QgZXhpc3QnLFxuICAgICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGN1dG9mZlRpbWUgPSBEYXRlLm5vdygpIC0gKHRoaXMuY29uZmlnLmNsZWFudXAubG9ncy5yZXRlbnRpb25EYXlzICogMjQgKiA2MCAqIDYwICogMTAwMCk7XG4gICAgICBjb25zdCBtYXhTaXplID0gdGhpcy5jb25maWcuY2xlYW51cC5sb2dzLm1heFNpemVNQiAqIDEwMjQgKiAxMDI0O1xuXG4gICAgICBjb25zdCBmaWxlcyA9IGZzLnJlYWRkaXJTeW5jKGxvZ3NEaXIpO1xuICAgICAgXG4gICAgICBmb3IgKGNvbnN0IGZpbGUgb2YgZmlsZXMpIHtcbiAgICAgICAgY29uc3QgZmlsZVBhdGggPSBwYXRoLmpvaW4obG9nc0RpciwgZmlsZSk7XG4gICAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMoZmlsZVBhdGgpO1xuICAgICAgICBcbiAgICAgICAgLy8gUmVtb3ZlIG9sZCBmaWxlc1xuICAgICAgICBpZiAoc3RhdHMubXRpbWUuZ2V0VGltZSgpIDwgY3V0b2ZmVGltZSkge1xuICAgICAgICAgIGJ5dGVzRnJlZWQgKz0gc3RhdHMuc2l6ZTtcbiAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICBmaWxlc1Byb2Nlc3NlZCsrO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gUm90YXRlIGxhcmdlIGZpbGVzXG4gICAgICAgIGlmIChzdGF0cy5zaXplID4gbWF4U2l6ZSkge1xuICAgICAgICAgIGNvbnN0IHRpbWVzdGFtcCA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKS5yZXBsYWNlKC9bOi5dL2csICctJyk7XG4gICAgICAgICAgY29uc3Qgcm90YXRlZFBhdGggPSBgJHtmaWxlUGF0aH0uJHt0aW1lc3RhbXB9YDtcbiAgICAgICAgICBcbiAgICAgICAgICBmcy5yZW5hbWVTeW5jKGZpbGVQYXRoLCByb3RhdGVkUGF0aCk7XG4gICAgICAgICAgZnMud3JpdGVGaWxlU3luYyhmaWxlUGF0aCwgJycpOyAvLyBDcmVhdGUgbmV3IGVtcHR5IGZpbGVcbiAgICAgICAgICBmaWxlc1Byb2Nlc3NlZCsrO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6IGBDbGVhbmVkIHVwICR7ZmlsZXNQcm9jZXNzZWR9IGxvZyBmaWxlc2AsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBieXRlc0ZyZWVkLFxuICAgICAgICBmaWxlc1Byb2Nlc3NlZFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnTG9nIGNsZWFudXAgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbiB1cCBtZXRyaWMgZmlsZXNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgY2xlYW51cE1ldHJpY3MoKTogUHJvbWlzZTxNYWludGVuYW5jZVJlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgbGV0IGJ5dGVzRnJlZWQgPSAwO1xuICAgIGxldCBmaWxlc1Byb2Nlc3NlZCA9IDA7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgbWV0cmljc0RpciA9IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi8uLi9tZXRyaWNzJyk7XG4gICAgICBpZiAoIWZzLmV4aXN0c1N5bmMobWV0cmljc0RpcikpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICAgIG1lc3NhZ2U6ICdNZXRyaWNzIGRpcmVjdG9yeSBkb2VzIG5vdCBleGlzdCcsXG4gICAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWVcbiAgICAgICAgfTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgY3V0b2ZmVGltZSA9IERhdGUubm93KCkgLSAodGhpcy5jb25maWcuY2xlYW51cC5tZXRyaWNzLnJldGVudGlvbkRheXMgKiAyNCAqIDYwICogNjAgKiAxMDAwKTtcbiAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmMobWV0cmljc0Rpcik7XG4gICAgICBcbiAgICAgIGZvciAoY29uc3QgZmlsZSBvZiBmaWxlcykge1xuICAgICAgICBpZiAoZmlsZS5lbmRzV2l0aCgnLmpzb24nKSkge1xuICAgICAgICAgIGNvbnN0IGZpbGVQYXRoID0gcGF0aC5qb2luKG1ldHJpY3NEaXIsIGZpbGUpO1xuICAgICAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMoZmlsZVBhdGgpO1xuICAgICAgICAgIFxuICAgICAgICAgIGlmIChzdGF0cy5tdGltZS5nZXRUaW1lKCkgPCBjdXRvZmZUaW1lKSB7XG4gICAgICAgICAgICBieXRlc0ZyZWVkICs9IHN0YXRzLnNpemU7XG4gICAgICAgICAgICBmcy51bmxpbmtTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgICAgIGZpbGVzUHJvY2Vzc2VkKys7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6IGBDbGVhbmVkIHVwICR7ZmlsZXNQcm9jZXNzZWR9IG1ldHJpYyBmaWxlc2AsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBieXRlc0ZyZWVkLFxuICAgICAgICBmaWxlc1Byb2Nlc3NlZFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnTWV0cmljcyBjbGVhbnVwIGZhaWxlZCcsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW4gdXAgYnVpbGQgYXJ0aWZhY3RzXG4gICAqL1xuICBwcml2YXRlIGFzeW5jIGNsZWFudXBCdWlsZHMoKTogUHJvbWlzZTxNYWludGVuYW5jZVJlc3VsdD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgbGV0IGJ5dGVzRnJlZWQgPSAwO1xuICAgIGxldCBmaWxlc1Byb2Nlc3NlZCA9IDA7XG5cbiAgICB0cnkge1xuICAgICAgY29uc3QgYnVpbGREaXJzID0gW1xuICAgICAgICBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vZGlzdCcpLFxuICAgICAgICBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vY292ZXJhZ2UnKSxcbiAgICAgICAgcGF0aC5qb2luKF9fZGlybmFtZSwgJy4uLy4uLy5ueWNfb3V0cHV0JylcbiAgICAgIF07XG5cbiAgICAgIC8vIEFkZCBMYW1iZGEgZGlzdCBkaXJlY3Rvcmllc1xuICAgICAgY29uc3QgbGFtYmRhc0RpciA9IHBhdGguam9pbihfX2Rpcm5hbWUsICcuLi9sYW1iZGFzJyk7XG4gICAgICBpZiAoZnMuZXhpc3RzU3luYyhsYW1iZGFzRGlyKSkge1xuICAgICAgICBjb25zdCBsYW1iZGFEaXJzID0gZnMucmVhZGRpclN5bmMobGFtYmRhc0Rpcik7XG4gICAgICAgIGxhbWJkYURpcnMuZm9yRWFjaChkaXIgPT4ge1xuICAgICAgICAgIGNvbnN0IGRpc3RQYXRoID0gcGF0aC5qb2luKGxhbWJkYXNEaXIsIGRpciwgJ2Rpc3QnKTtcbiAgICAgICAgICBpZiAoZnMuZXhpc3RzU3luYyhkaXN0UGF0aCkpIHtcbiAgICAgICAgICAgIGJ1aWxkRGlycy5wdXNoKGRpc3RQYXRoKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBjdXRvZmZUaW1lID0gRGF0ZS5ub3coKSAtICh0aGlzLmNvbmZpZy5jbGVhbnVwLmJ1aWxkcy5yZXRlbnRpb25EYXlzICogMjQgKiA2MCAqIDYwICogMTAwMCk7XG5cbiAgICAgIGZvciAoY29uc3QgYnVpbGREaXIgb2YgYnVpbGREaXJzKSB7XG4gICAgICAgIGlmIChmcy5leGlzdHNTeW5jKGJ1aWxkRGlyKSkge1xuICAgICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuY2xlYW5EaXJlY3RvcnkoYnVpbGREaXIsIGN1dG9mZlRpbWUpO1xuICAgICAgICAgIGJ5dGVzRnJlZWQgKz0gcmVzdWx0LmJ5dGVzRnJlZWQ7XG4gICAgICAgICAgZmlsZXNQcm9jZXNzZWQgKz0gcmVzdWx0LmZpbGVzUHJvY2Vzc2VkO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6IGBDbGVhbmVkIHVwICR7ZmlsZXNQcm9jZXNzZWR9IGJ1aWxkIGZpbGVzYCxcbiAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGJ5dGVzRnJlZWQsXG4gICAgICAgIGZpbGVzUHJvY2Vzc2VkXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG1lc3NhZ2U6ICdCdWlsZCBjbGVhbnVwIGZhaWxlZCcsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ2xlYW4gdXAgRG9ja2VyIHJlc291cmNlc1xuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBjbGVhbnVwRG9ja2VyKCk6IFByb21pc2U8TWFpbnRlbmFuY2VSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxldCBieXRlc0ZyZWVkID0gMDtcblxuICAgIHRyeSB7XG4gICAgICBjb25zdCBjb21tYW5kczogc3RyaW5nW10gPSBbXTtcblxuICAgICAgaWYgKHRoaXMuY29uZmlnLmNsZWFudXAuZG9ja2VyLmNsZWFuSW1hZ2VzKSB7XG4gICAgICAgIGNvbW1hbmRzLnB1c2goJ2RvY2tlciBpbWFnZSBwcnVuZSAtZicpO1xuICAgICAgfVxuXG4gICAgICBpZiAodGhpcy5jb25maWcuY2xlYW51cC5kb2NrZXIuY2xlYW5Wb2x1bWVzKSB7XG4gICAgICAgIGNvbW1hbmRzLnB1c2goJ2RvY2tlciB2b2x1bWUgcHJ1bmUgLWYnKTtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuY29uZmlnLmNsZWFudXAuZG9ja2VyLmNsZWFuTmV0d29ya3MpIHtcbiAgICAgICAgY29tbWFuZHMucHVzaCgnZG9ja2VyIG5ldHdvcmsgcHJ1bmUgLWYnKTtcbiAgICAgIH1cblxuICAgICAgZm9yIChjb25zdCBjb21tYW5kIG9mIGNvbW1hbmRzKSB7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZXhlY3V0ZUNvbW1hbmQoY29tbWFuZCk7XG4gICAgICAgIGlmICghcmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYERvY2tlciBjbGVhbnVwIGNvbW1hbmQgZmFpbGVkOiAke2NvbW1hbmR9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgbWVzc2FnZTogYEV4ZWN1dGVkICR7Y29tbWFuZHMubGVuZ3RofSBEb2NrZXIgY2xlYW51cCBjb21tYW5kc2AsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBieXRlc0ZyZWVkXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG1lc3NhZ2U6ICdEb2NrZXIgY2xlYW51cCBmYWlsZWQnLFxuICAgICAgICBkdXJhdGlvbjogRGF0ZS5ub3coKSAtIHN0YXJ0VGltZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENsZWFuIHVwIHRlbXBvcmFyeSBmaWxlc1xuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBjbGVhbnVwVGVtcCgpOiBQcm9taXNlPE1haW50ZW5hbmNlUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICBsZXQgYnl0ZXNGcmVlZCA9IDA7XG4gICAgbGV0IGZpbGVzUHJvY2Vzc2VkID0gMDtcblxuICAgIHRyeSB7XG4gICAgICBmb3IgKGNvbnN0IGRpcmVjdG9yeSBvZiB0aGlzLmNvbmZpZy5jbGVhbnVwLnRlbXAuZGlyZWN0b3JpZXMpIHtcbiAgICAgICAgaWYgKGRpcmVjdG9yeS5pbmNsdWRlcygnKicpKSB7XG4gICAgICAgICAgLy8gSGFuZGxlIGdsb2IgcGF0dGVybnNcbiAgICAgICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmV4ZWN1dGVDb21tYW5kKGBybSAtcmYgJHtkaXJlY3Rvcnl9YCk7XG4gICAgICAgICAgaWYgKHJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgICAgICBmaWxlc1Byb2Nlc3NlZCsrO1xuICAgICAgICAgIH1cbiAgICAgICAgfSBlbHNlIGlmIChmcy5leGlzdHNTeW5jKGRpcmVjdG9yeSkpIHtcbiAgICAgICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmNsZWFuRGlyZWN0b3J5KGRpcmVjdG9yeSwgMCk7IC8vIENsZWFuIGFsbCBmaWxlc1xuICAgICAgICAgIGJ5dGVzRnJlZWQgKz0gcmVzdWx0LmJ5dGVzRnJlZWQ7XG4gICAgICAgICAgZmlsZXNQcm9jZXNzZWQgKz0gcmVzdWx0LmZpbGVzUHJvY2Vzc2VkO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6IGBDbGVhbmVkIHVwICR7ZmlsZXNQcm9jZXNzZWR9IHRlbXBvcmFyeSBmaWxlc2AsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBieXRlc0ZyZWVkLFxuICAgICAgICBmaWxlc1Byb2Nlc3NlZFxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnVGVtcG9yYXJ5IGZpbGVzIGNsZWFudXAgZmFpbGVkJyxcbiAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlXG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBPcHRpbWl6ZSBsb2cgZmlsZXNcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgb3B0aW1pemVMb2dzKCk6IFByb21pc2U8TWFpbnRlbmFuY2VSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGxldCBieXRlc0ZyZWVkID0gMDtcbiAgICBsZXQgZmlsZXNQcm9jZXNzZWQgPSAwO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGxvZ3NEaXIgPSBwYXRoLmpvaW4oX19kaXJuYW1lLCAnLi4vLi4vbG9ncycpO1xuICAgICAgaWYgKCFmcy5leGlzdHNTeW5jKGxvZ3NEaXIpKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgICBtZXNzYWdlOiAnTG9ncyBkaXJlY3RvcnkgZG9lcyBub3QgZXhpc3QnLFxuICAgICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lXG4gICAgICAgIH07XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGZpbGVzID0gZnMucmVhZGRpclN5bmMobG9nc0RpcikuZmlsdGVyKGZpbGUgPT4gZmlsZS5lbmRzV2l0aCgnLmxvZycpKTtcbiAgICAgIFxuICAgICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XG4gICAgICAgIGNvbnN0IGZpbGVQYXRoID0gcGF0aC5qb2luKGxvZ3NEaXIsIGZpbGUpO1xuICAgICAgICBjb25zdCBzdGF0cyA9IGZzLnN0YXRTeW5jKGZpbGVQYXRoKTtcbiAgICAgICAgXG4gICAgICAgIGlmIChzdGF0cy5zaXplID4gMTAyNCAqIDEwMjQpIHsgLy8gRmlsZXMgbGFyZ2VyIHRoYW4gMU1CXG4gICAgICAgICAgY29uc3QgY29tcHJlc3NlZFBhdGggPSBgJHtmaWxlUGF0aH0uZ3pgO1xuICAgICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuZXhlY3V0ZUNvbW1hbmQoYGd6aXAgLWMgXCIke2ZpbGVQYXRofVwiID4gXCIke2NvbXByZXNzZWRQYXRofVwiYCk7XG4gICAgICAgICAgXG4gICAgICAgICAgaWYgKHJlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgICAgICBjb25zdCBjb21wcmVzc2VkU3RhdHMgPSBmcy5zdGF0U3luYyhjb21wcmVzc2VkUGF0aCk7XG4gICAgICAgICAgICBieXRlc0ZyZWVkICs9IHN0YXRzLnNpemUgLSBjb21wcmVzc2VkU3RhdHMuc2l6ZTtcbiAgICAgICAgICAgIGZzLnVubGlua1N5bmMoZmlsZVBhdGgpOyAvLyBSZW1vdmUgb3JpZ2luYWxcbiAgICAgICAgICAgIGZpbGVzUHJvY2Vzc2VkKys7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6IGBPcHRpbWl6ZWQgJHtmaWxlc1Byb2Nlc3NlZH0gbG9nIGZpbGVzYCxcbiAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGJ5dGVzRnJlZWQsXG4gICAgICAgIGZpbGVzUHJvY2Vzc2VkXG4gICAgICB9O1xuXG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgIG1lc3NhZ2U6ICdMb2cgb3B0aW1pemF0aW9uIGZhaWxlZCcsXG4gICAgICAgIGR1cmF0aW9uOiBEYXRlLm5vdygpIC0gc3RhcnRUaW1lLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogT3B0aW1pemUgZGF0YWJhc2VcbiAgICovXG4gIHByaXZhdGUgYXN5bmMgb3B0aW1pemVEYXRhYmFzZSgpOiBQcm9taXNlPE1haW50ZW5hbmNlUmVzdWx0PiB7XG4gICAgY29uc3Qgc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcblxuICAgIHRyeSB7XG4gICAgICAvLyBGb3IgRHluYW1vREIgTG9jYWwsIHRoZXJlJ3Mgbm90IG11Y2ggb3B0aW1pemF0aW9uIHdlIGNhbiBkb1xuICAgICAgLy8gVGhpcyBpcyBhIHBsYWNlaG9sZGVyIGZvciBmdXR1cmUgZGF0YWJhc2Ugb3B0aW1pemF0aW9uIHRhc2tzXG4gICAgICBcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIG1lc3NhZ2U6ICdEYXRhYmFzZSBvcHRpbWl6YXRpb24gY29tcGxldGVkIChubyBhY3Rpb25zIG5lZWRlZCBmb3IgRHluYW1vREIgTG9jYWwpJyxcbiAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWVcbiAgICAgIH07XG5cbiAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgbWVzc2FnZTogJ0RhdGFiYXNlIG9wdGltaXphdGlvbiBmYWlsZWQnLFxuICAgICAgICBkdXJhdGlvbjogRGF0ZS5ub3coKSAtIHN0YXJ0VGltZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE1vbml0b3Igc3lzdGVtIHJlc291cmNlc1xuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBtb25pdG9yUmVzb3VyY2VzKCk6IFByb21pc2U8TWFpbnRlbmFuY2VSZXN1bHQ+IHtcbiAgICBjb25zdCBzdGFydFRpbWUgPSBEYXRlLm5vdygpO1xuICAgIGNvbnN0IHdhcm5pbmdzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgdHJ5IHtcbiAgICAgIC8vIENoZWNrIGRpc2sgc3BhY2VcbiAgICAgIGNvbnN0IGRpc2tSZXN1bHQgPSBhd2FpdCB0aGlzLmV4ZWN1dGVDb21tYW5kKCdkZiAtaCAuJyk7XG4gICAgICBpZiAoZGlza1Jlc3VsdC5zdWNjZXNzKSB7XG4gICAgICAgIGNvbnN0IGRpc2tVc2FnZSA9IHRoaXMucGFyc2VEaXNrVXNhZ2UoZGlza1Jlc3VsdC5vdXRwdXQpO1xuICAgICAgICBpZiAoZGlza1VzYWdlID4gdGhpcy5jb25maWcubW9uaXRvcmluZy5kaXNrU3BhY2VUaHJlc2hvbGQpIHtcbiAgICAgICAgICB3YXJuaW5ncy5wdXNoKGBIaWdoIGRpc2sgdXNhZ2U6ICR7KGRpc2tVc2FnZSAqIDEwMCkudG9GaXhlZCgxKX0lYCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgbWVtb3J5IHVzYWdlXG4gICAgICBjb25zdCBtZW1SZXN1bHQgPSBhd2FpdCB0aGlzLmV4ZWN1dGVDb21tYW5kKCdmcmVlIC1tJyk7XG4gICAgICBpZiAobWVtUmVzdWx0LnN1Y2Nlc3MpIHtcbiAgICAgICAgY29uc3QgbWVtVXNhZ2UgPSB0aGlzLnBhcnNlTWVtb3J5VXNhZ2UobWVtUmVzdWx0Lm91dHB1dCk7XG4gICAgICAgIGlmIChtZW1Vc2FnZSA+IHRoaXMuY29uZmlnLm1vbml0b3JpbmcubWVtb3J5VGhyZXNob2xkKSB7XG4gICAgICAgICAgd2FybmluZ3MucHVzaChgSGlnaCBtZW1vcnkgdXNhZ2U6ICR7KG1lbVVzYWdlICogMTAwKS50b0ZpeGVkKDEpfSVgKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBzdWNjZXNzOiB0cnVlLFxuICAgICAgICBtZXNzYWdlOiB3YXJuaW5ncy5sZW5ndGggPiAwIFxuICAgICAgICAgID8gYFJlc291cmNlIG1vbml0b3JpbmcgY29tcGxldGVkIHdpdGggJHt3YXJuaW5ncy5sZW5ndGh9IHdhcm5pbmdzYFxuICAgICAgICAgIDogJ1Jlc291cmNlIG1vbml0b3JpbmcgY29tcGxldGVkIC0gYWxsIHN5c3RlbXMgbm9ybWFsJyxcbiAgICAgICAgZHVyYXRpb246IERhdGUubm93KCkgLSBzdGFydFRpbWUsXG4gICAgICAgIGRldGFpbHM6IHsgd2FybmluZ3MgfVxuICAgICAgfTtcblxuICAgIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBtZXNzYWdlOiAnUmVzb3VyY2UgbW9uaXRvcmluZyBmYWlsZWQnLFxuICAgICAgICBkdXJhdGlvbjogRGF0ZS5ub3coKSAtIHN0YXJ0VGltZSxcbiAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENsZWFuIGRpcmVjdG9yeSByZWN1cnNpdmVseVxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBjbGVhbkRpcmVjdG9yeShkaXJQYXRoOiBzdHJpbmcsIGN1dG9mZlRpbWU6IG51bWJlcik6IFByb21pc2U8eyBieXRlc0ZyZWVkOiBudW1iZXI7IGZpbGVzUHJvY2Vzc2VkOiBudW1iZXIgfT4ge1xuICAgIGxldCBieXRlc0ZyZWVkID0gMDtcbiAgICBsZXQgZmlsZXNQcm9jZXNzZWQgPSAwO1xuXG4gICAgaWYgKCFmcy5leGlzdHNTeW5jKGRpclBhdGgpKSB7XG4gICAgICByZXR1cm4geyBieXRlc0ZyZWVkLCBmaWxlc1Byb2Nlc3NlZCB9O1xuICAgIH1cblxuICAgIGNvbnN0IGl0ZW1zID0gZnMucmVhZGRpclN5bmMoZGlyUGF0aCk7XG4gICAgXG4gICAgZm9yIChjb25zdCBpdGVtIG9mIGl0ZW1zKSB7XG4gICAgICBjb25zdCBpdGVtUGF0aCA9IHBhdGguam9pbihkaXJQYXRoLCBpdGVtKTtcbiAgICAgIGNvbnN0IHN0YXRzID0gZnMuc3RhdFN5bmMoaXRlbVBhdGgpO1xuICAgICAgXG4gICAgICBpZiAoc3RhdHMuaXNEaXJlY3RvcnkoKSkge1xuICAgICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCB0aGlzLmNsZWFuRGlyZWN0b3J5KGl0ZW1QYXRoLCBjdXRvZmZUaW1lKTtcbiAgICAgICAgYnl0ZXNGcmVlZCArPSByZXN1bHQuYnl0ZXNGcmVlZDtcbiAgICAgICAgZmlsZXNQcm9jZXNzZWQgKz0gcmVzdWx0LmZpbGVzUHJvY2Vzc2VkO1xuICAgICAgICBcbiAgICAgICAgLy8gUmVtb3ZlIGVtcHR5IGRpcmVjdG9yaWVzXG4gICAgICAgIGlmIChmcy5yZWFkZGlyU3luYyhpdGVtUGF0aCkubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgZnMucm1kaXJTeW5jKGl0ZW1QYXRoKTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChjdXRvZmZUaW1lID09PSAwIHx8IHN0YXRzLm10aW1lLmdldFRpbWUoKSA8IGN1dG9mZlRpbWUpIHtcbiAgICAgICAgYnl0ZXNGcmVlZCArPSBzdGF0cy5zaXplO1xuICAgICAgICBmcy51bmxpbmtTeW5jKGl0ZW1QYXRoKTtcbiAgICAgICAgZmlsZXNQcm9jZXNzZWQrKztcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4geyBieXRlc0ZyZWVkLCBmaWxlc1Byb2Nlc3NlZCB9O1xuICB9XG5cbiAgLyoqXG4gICAqIEV4ZWN1dGUgc2hlbGwgY29tbWFuZFxuICAgKi9cbiAgcHJpdmF0ZSBhc3luYyBleGVjdXRlQ29tbWFuZChjb21tYW5kOiBzdHJpbmcpOiBQcm9taXNlPHsgc3VjY2VzczogYm9vbGVhbjsgb3V0cHV0OiBzdHJpbmc7IGVycm9yPzogc3RyaW5nIH0+IHtcbiAgICByZXR1cm4gbmV3IFByb21pc2UoKHJlc29sdmUpID0+IHtcbiAgICAgIGNvbnN0IFtjbWQsIC4uLmFyZ3NdID0gY29tbWFuZC5zcGxpdCgnICcpO1xuICAgICAgY29uc3QgcHJvY2VzcyA9IHNwYXduKGNtZCwgYXJncywgeyBzdGRpbzogJ3BpcGUnIH0pO1xuXG4gICAgICBsZXQgc3Rkb3V0ID0gJyc7XG4gICAgICBsZXQgc3RkZXJyID0gJyc7XG5cbiAgICAgIHByb2Nlc3Muc3Rkb3V0Py5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgICAgc3Rkb3V0ICs9IGRhdGEudG9TdHJpbmcoKTtcbiAgICAgIH0pO1xuXG4gICAgICBwcm9jZXNzLnN0ZGVycj8ub24oJ2RhdGEnLCAoZGF0YTogQnVmZmVyKSA9PiB7XG4gICAgICAgIHN0ZGVyciArPSBkYXRhLnRvU3RyaW5nKCk7XG4gICAgICB9KTtcblxuICAgICAgcHJvY2Vzcy5vbignZXJyb3InLCAoZXJyb3IpID0+IHtcbiAgICAgICAgcmVzb2x2ZSh7XG4gICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgb3V0cHV0OiBzdGRvdXQsXG4gICAgICAgICAgZXJyb3I6IGVycm9yLm1lc3NhZ2VcbiAgICAgICAgfSk7XG4gICAgICB9KTtcblxuICAgICAgcHJvY2Vzcy5vbignZXhpdCcsIChjb2RlKSA9PiB7XG4gICAgICAgIHJlc29sdmUoe1xuICAgICAgICAgIHN1Y2Nlc3M6IGNvZGUgPT09IDAsXG4gICAgICAgICAgb3V0cHV0OiBzdGRvdXQsXG4gICAgICAgICAgZXJyb3I6IGNvZGUgIT09IDAgPyBzdGRlcnIgOiB1bmRlZmluZWRcbiAgICAgICAgfSk7XG4gICAgICB9KTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQYXJzZSBkaXNrIHVzYWdlIGZyb20gZGYgb3V0cHV0XG4gICAqL1xuICBwcml2YXRlIHBhcnNlRGlza1VzYWdlKG91dHB1dDogc3RyaW5nKTogbnVtYmVyIHtcbiAgICBjb25zdCBsaW5lcyA9IG91dHB1dC5zcGxpdCgnXFxuJyk7XG4gICAgaWYgKGxpbmVzLmxlbmd0aCA+IDEpIHtcbiAgICAgIGNvbnN0IHBhcnRzID0gbGluZXNbMV0uc3BsaXQoL1xccysvKTtcbiAgICAgIGlmIChwYXJ0cy5sZW5ndGggPj0gNSkge1xuICAgICAgICBjb25zdCB1c2FnZVBlcmNlbnQgPSBwYXJ0c1s0XS5yZXBsYWNlKCclJywgJycpO1xuICAgICAgICByZXR1cm4gcGFyc2VJbnQodXNhZ2VQZXJjZW50KSAvIDEwMDtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIDA7XG4gIH1cblxuICAvKipcbiAgICogUGFyc2UgbWVtb3J5IHVzYWdlIGZyb20gZnJlZSBvdXRwdXRcbiAgICovXG4gIHByaXZhdGUgcGFyc2VNZW1vcnlVc2FnZShvdXRwdXQ6IHN0cmluZyk6IG51bWJlciB7XG4gICAgY29uc3QgbGluZXMgPSBvdXRwdXQuc3BsaXQoJ1xcbicpO1xuICAgIGZvciAoY29uc3QgbGluZSBvZiBsaW5lcykge1xuICAgICAgaWYgKGxpbmUuc3RhcnRzV2l0aCgnTWVtOicpKSB7XG4gICAgICAgIGNvbnN0IHBhcnRzID0gbGluZS5zcGxpdCgvXFxzKy8pO1xuICAgICAgICBpZiAocGFydHMubGVuZ3RoID49IDMpIHtcbiAgICAgICAgICBjb25zdCB0b3RhbCA9IHBhcnNlSW50KHBhcnRzWzFdKTtcbiAgICAgICAgICBjb25zdCB1c2VkID0gcGFyc2VJbnQocGFydHNbMl0pO1xuICAgICAgICAgIHJldHVybiB1c2VkIC8gdG90YWw7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIDA7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlIGRheXMgc2luY2UgZGF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBkYXlzU2luY2UoZGF0ZTogRGF0ZSk6IG51bWJlciB7XG4gICAgcmV0dXJuIE1hdGguZmxvb3IoKERhdGUubm93KCkgLSBkYXRlLmdldFRpbWUoKSkgLyAoMjQgKiA2MCAqIDYwICogMTAwMCkpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlIHJlY29tbWVuZGF0aW9ucyBiYXNlZCBvbiBtYWludGVuYW5jZSByZXN1bHRzXG4gICAqL1xuICBwcml2YXRlIGdlbmVyYXRlUmVjb21tZW5kYXRpb25zKHJlc3VsdHM6IHsgW3Rhc2tOYW1lOiBzdHJpbmddOiBNYWludGVuYW5jZVJlc3VsdCB9KTogc3RyaW5nW10ge1xuICAgIGNvbnN0IHJlY29tbWVuZGF0aW9uczogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIENoZWNrIGZvciBmYWlsZWQgdGFza3NcbiAgICBjb25zdCBmYWlsZWRUYXNrcyA9IE9iamVjdC5lbnRyaWVzKHJlc3VsdHMpLmZpbHRlcigoW18sIHJlc3VsdF0pID0+ICFyZXN1bHQuc3VjY2Vzcyk7XG4gICAgaWYgKGZhaWxlZFRhc2tzLmxlbmd0aCA+IDApIHtcbiAgICAgIHJlY29tbWVuZGF0aW9ucy5wdXNoKGAke2ZhaWxlZFRhc2tzLmxlbmd0aH0gbWFpbnRlbmFuY2UgdGFzayhzKSBmYWlsZWQgLSBjaGVjayBsb2dzIGZvciBkZXRhaWxzYCk7XG4gICAgfVxuXG4gICAgLy8gQ2hlY2sgZm9yIGhpZ2ggcmVzb3VyY2UgdXNhZ2VcbiAgICBjb25zdCByZXNvdXJjZVJlc3VsdCA9IHJlc3VsdHNbJ21vbml0b3ItcmVzb3VyY2VzJ107XG4gICAgaWYgKHJlc291cmNlUmVzdWx0Py5kZXRhaWxzPy53YXJuaW5ncz8ubGVuZ3RoID4gMCkge1xuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goJ0hpZ2ggcmVzb3VyY2UgdXNhZ2UgZGV0ZWN0ZWQgLSBjb25zaWRlciBjbGVhbnVwIG9yIG9wdGltaXphdGlvbicpO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGZvciBsYXJnZSBhbW91bnQgb2YgZGF0YSBjbGVhbmVkXG4gICAgY29uc3QgdG90YWxCeXRlc0ZyZWVkID0gT2JqZWN0LnZhbHVlcyhyZXN1bHRzKS5yZWR1Y2UoKHN1bSwgcmVzdWx0KSA9PiBcbiAgICAgIHN1bSArIChyZXN1bHQuYnl0ZXNGcmVlZCB8fCAwKSwgMFxuICAgICk7XG4gICAgXG4gICAgaWYgKHRvdGFsQnl0ZXNGcmVlZCA+IDEwMCAqIDEwMjQgKiAxMDI0KSB7IC8vIE1vcmUgdGhhbiAxMDBNQlxuICAgICAgcmVjb21tZW5kYXRpb25zLnB1c2goJ0xhcmdlIGFtb3VudCBvZiBkYXRhIGNsZWFuZWQgLSBjb25zaWRlciBhZGp1c3RpbmcgcmV0ZW50aW9uIHBvbGljaWVzJyk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlY29tbWVuZGF0aW9ucztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgbWFpbnRlbmFuY2Ugc3RhdGlzdGljc1xuICAgKi9cbiAgZ2V0U3RhdHMoKTogYW55IHtcbiAgICBjb25zdCBlbmFibGVkVGFza3MgPSBBcnJheS5mcm9tKHRoaXMudGFza3MudmFsdWVzKCkpLmZpbHRlcih0ID0+IHQuZW5hYmxlZCk7XG4gICAgY29uc3QgdGFza3NXaXRoTGFzdFJ1biA9IGVuYWJsZWRUYXNrcy5maWx0ZXIodCA9PiB0Lmxhc3RSdW4pO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGlzUnVubmluZzogdGhpcy5pc1J1bm5pbmcsXG4gICAgICB0b3RhbFRhc2tzOiB0aGlzLnRhc2tzLnNpemUsXG4gICAgICBlbmFibGVkVGFza3M6IGVuYWJsZWRUYXNrcy5sZW5ndGgsXG4gICAgICB0YXNrc1dpdGhIaXN0b3J5OiB0YXNrc1dpdGhMYXN0UnVuLmxlbmd0aCxcbiAgICAgIGxhc3RSdW5UaW1lczogT2JqZWN0LmZyb21FbnRyaWVzKFxuICAgICAgICB0YXNrc1dpdGhMYXN0UnVuLm1hcCh0ID0+IFt0Lm5hbWUsIHQubGFzdFJ1bl0pXG4gICAgICApXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSdW4gbWFpbnRlbmFuY2UgdGFza3MgbWFudWFsbHlcbiAgICovXG4gIGFzeW5jIHJ1bk1hbnVhbE1haW50ZW5hbmNlKHRhc2tOYW1lcz86IHN0cmluZ1tdKTogUHJvbWlzZTxNYWludGVuYW5jZVJlcG9ydD4ge1xuICAgIGNvbnN0IHRhc2tzVG9SdW4gPSB0YXNrTmFtZXMgfHwgQXJyYXkuZnJvbSh0aGlzLnRhc2tzLmtleXMoKSk7XG4gICAgcmV0dXJuIHRoaXMucnVuVGFza3ModGFza3NUb1J1bik7XG4gIH1cbn1cblxuLy8gQ0xJIGludGVyZmFjZVxuYXN5bmMgZnVuY3Rpb24gbWFpbigpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc3QgYXJncyA9IHByb2Nlc3MuYXJndi5zbGljZSgyKTtcbiAgXG4gIGlmIChhcmdzLmluY2x1ZGVzKCctLWhlbHAnKSB8fCBhcmdzLmluY2x1ZGVzKCctaCcpKSB7XG4gICAgZGlzcGxheUhlbHAoKTtcbiAgICByZXR1cm47XG4gIH1cbiAgXG4gIGNvbnN0IG1haW50ZW5hbmNlID0gbmV3IE1haW50ZW5hbmNlQXV0b21hdGlvbigpO1xuICBjb25zdCBhY3Rpb24gPSBhcmdzWzBdIHx8ICdzdGFydCc7XG4gIFxuICB0cnkge1xuICAgIHN3aXRjaCAoYWN0aW9uKSB7XG4gICAgICBjYXNlICdzdGFydCc6XG4gICAgICAgIG1haW50ZW5hbmNlLnN0YXJ0KCk7XG4gICAgICAgIFxuICAgICAgICAvLyBLZWVwIHJ1bm5pbmcgdW50aWwgaW50ZXJydXB0ZWRcbiAgICAgICAgcHJvY2Vzcy5vbignU0lHSU5UJywgKCkgPT4ge1xuICAgICAgICAgIGNvbnNvbGUubG9nKCdcXG7wn5uRIFN0b3BwaW5nIG1haW50ZW5hbmNlIGF1dG9tYXRpb24uLi4nKTtcbiAgICAgICAgICBtYWludGVuYW5jZS5zdG9wKCk7XG4gICAgICAgICAgcHJvY2Vzcy5leGl0KDApO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEtlZXAgcHJvY2VzcyBhbGl2ZVxuICAgICAgICBhd2FpdCBuZXcgUHJvbWlzZSgoKSA9PiB7fSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgICBcbiAgICAgIGNhc2UgJ3J1bic6XG4gICAgICAgIGNvbnN0IHRhc2tOYW1lcyA9IGFyZ3Muc2xpY2UoMSk7XG4gICAgICAgIGNvbnN0IHJlcG9ydCA9IGF3YWl0IG1haW50ZW5hbmNlLnJ1bk1hbnVhbE1haW50ZW5hbmNlKHRhc2tOYW1lcy5sZW5ndGggPiAwID8gdGFza05hbWVzIDogdW5kZWZpbmVkKTtcbiAgICAgICAgY29uc29sZS5sb2coSlNPTi5zdHJpbmdpZnkocmVwb3J0LCBudWxsLCAyKSk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgICBcbiAgICAgIGNhc2UgJ3N0YXRzJzpcbiAgICAgICAgY29uc3Qgc3RhdHMgPSBtYWludGVuYW5jZS5nZXRTdGF0cygpO1xuICAgICAgICBjb25zb2xlLmxvZyhKU09OLnN0cmluZ2lmeShzdGF0cywgbnVsbCwgMikpO1xuICAgICAgICBicmVhaztcbiAgICAgICAgXG4gICAgICBkZWZhdWx0OlxuICAgICAgICBjb25zb2xlLmVycm9yKGBVbmtub3duIGFjdGlvbjogJHthY3Rpb259YCk7XG4gICAgICAgIGRpc3BsYXlIZWxwKCk7XG4gICAgICAgIHByb2Nlc3MuZXhpdCgxKTtcbiAgICB9XG4gICAgXG4gIH0gY2F0Y2ggKGVycm9yOiBhbnkpIHtcbiAgICBjb25zb2xlLmVycm9yKGDinYwgRXJyb3I6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICBwcm9jZXNzLmV4aXQoMSk7XG4gIH1cbn1cblxuZnVuY3Rpb24gZGlzcGxheUhlbHAoKTogdm9pZCB7XG4gIGNvbnNvbGUubG9nKGBcbvCflKcgTWFpbnRlbmFuY2UgQXV0b21hdGlvbiBTeXN0ZW1cblxuVXNhZ2U6IG5wbSBydW4gZGV2Om1haW50ZW5hbmNlIFthY3Rpb25dIFtvcHRpb25zXVxuXG5BY3Rpb25zOlxuICBzdGFydCAgICAgICAgICAgICAgICAgICAgICBTdGFydCBhdXRvbWF0ZWQgbWFpbnRlbmFuY2UgKGRlZmF1bHQpXG4gIHJ1biBbdGFzazFdIFt0YXNrMl0gLi4uICAgIFJ1biBzcGVjaWZpYyBtYWludGVuYW5jZSB0YXNrcyBtYW51YWxseVxuICBzdGF0cyAgICAgICAgICAgICAgICAgICAgICBTaG93IG1haW50ZW5hbmNlIHN0YXRpc3RpY3NcblxuQXZhaWxhYmxlIFRhc2tzOlxuICBjbGVhbnVwLWxvZ3MgICAgICAgICAgICAgIENsZWFuIHVwIG9sZCBsb2cgZmlsZXNcbiAgY2xlYW51cC1tZXRyaWNzICAgICAgICAgICBDbGVhbiB1cCBvbGQgbWV0cmljIGZpbGVzXG4gIGNsZWFudXAtYnVpbGRzICAgICAgICAgICAgQ2xlYW4gdXAgYnVpbGQgYXJ0aWZhY3RzXG4gIGNsZWFudXAtZG9ja2VyICAgICAgICAgICAgQ2xlYW4gdXAgRG9ja2VyIHJlc291cmNlc1xuICBjbGVhbnVwLXRlbXAgICAgICAgICAgICAgIENsZWFuIHVwIHRlbXBvcmFyeSBmaWxlc1xuICBvcHRpbWl6ZS1sb2dzICAgICAgICAgICAgIENvbXByZXNzIGFuZCBvcHRpbWl6ZSBsb2dzXG4gIG9wdGltaXplLWRhdGFiYXNlICAgICAgICAgT3B0aW1pemUgZGF0YWJhc2UgcGVyZm9ybWFuY2VcbiAgbW9uaXRvci1yZXNvdXJjZXMgICAgICAgICBNb25pdG9yIHN5c3RlbSByZXNvdXJjZXNcblxuT3B0aW9uczpcbiAgLS1oZWxwLCAtaCAgICAgICAgICAgICAgICBTaG93IHRoaXMgaGVscCBtZXNzYWdlXG5cbkV4YW1wbGVzOlxuICBucG0gcnVuIGRldjptYWludGVuYW5jZSAgICAgICAgICAgICAgICAgICAgICAgICMgU3RhcnQgYXV0b21hdGVkIG1haW50ZW5hbmNlXG4gIG5wbSBydW4gZGV2Om1haW50ZW5hbmNlIHJ1biAgICAgICAgICAgICAgICAgICAgIyBSdW4gYWxsIHRhc2tzIG1hbnVhbGx5XG4gIG5wbSBydW4gZGV2Om1haW50ZW5hbmNlIHJ1biBjbGVhbnVwLWxvZ3MgICAgICAjIFJ1biBzcGVjaWZpYyB0YXNrXG4gIG5wbSBydW4gZGV2Om1haW50ZW5hbmNlIHN0YXRzICAgICAgICAgICAgICAgICAjIFNob3cgc3RhdGlzdGljc1xuXG5UaGUgbWFpbnRlbmFuY2Ugc3lzdGVtIGF1dG9tYXRpY2FsbHkgcnVuczpcbiAg4oCiIERhaWx5OiBMb2cgY2xlYW51cCwgdGVtcCBjbGVhbnVwLCByZXNvdXJjZSBtb25pdG9yaW5nXG4gIOKAoiBXZWVrbHk6IE1ldHJpY3MgY2xlYW51cCwgYnVpbGQgY2xlYW51cCwgbG9nIG9wdGltaXphdGlvblxuICDigKIgTW9udGhseTogRG9ja2VyIGNsZWFudXAsIGRhdGFiYXNlIG9wdGltaXphdGlvblxuXG5FbnZpcm9ubWVudCBWYXJpYWJsZXM6XG4gIE1BSU5URU5BTkNFX0VOQUJMRUQgICAgICAgIEVuYWJsZS9kaXNhYmxlIG1haW50ZW5hbmNlIGF1dG9tYXRpb25cbiAgTE9HX1JFVEVOVElPTl9EQVlTICAgICAgICAgRGF5cyB0byBrZWVwIGxvZyBmaWxlc1xuICBNRVRSSUNTX1JFVEVOVElPTl9EQVlTICAgICBEYXlzIHRvIGtlZXAgbWV0cmljIGZpbGVzXG5gKTtcbn1cblxuaWYgKHJlcXVpcmUubWFpbiA9PT0gbW9kdWxlKSB7XG4gIG1haW4oKS5jYXRjaCgoZXJyb3IpID0+IHtcbiAgICBjb25zb2xlLmVycm9yKCfinYwgRmF0YWwgZXJyb3I6JywgZXJyb3IubWVzc2FnZSk7XG4gICAgcHJvY2Vzcy5leGl0KDEpO1xuICB9KTtcbn1cblxuZXhwb3J0IHsgTWFpbnRlbmFuY2VBdXRvbWF0aW9uLCBNYWludGVuYW5jZUNvbmZpZywgTWFpbnRlbmFuY2VUYXNrLCBNYWludGVuYW5jZVJlc3VsdCwgTWFpbnRlbmFuY2VSZXBvcnQgfTsiXX0=