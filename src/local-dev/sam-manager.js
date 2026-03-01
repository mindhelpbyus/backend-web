"use strict";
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
exports.samManager = exports.SAMLocalManager = void 0;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const axios_1 = __importDefault(require("axios"));
const config_manager_1 = require("./config-manager");
const logger_1 = require("../../shared/logger");
class SAMLocalManager {
    constructor(config) {
        this.process = null;
        this.logger = (0, logger_1.createLogger)('sam-manager');
        this.startTime = null;
        this.functions = [];
        const appConfig = config_manager_1.configManager.loadConfig();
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
    async start() {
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
            var _a, _b;
            this.process = (0, child_process_1.spawn)('sam', args, {
                stdio: ['pipe', 'pipe', 'pipe'],
                env: {
                    ...process.env,
                    DOCKER_HOST: process.env.DOCKER_HOST || 'unix:///var/run/docker.sock'
                }
            });
            this.startTime = new Date();
            let startupComplete = false;
            // Handle process output
            (_a = this.process.stdout) === null || _a === void 0 ? void 0 : _a.on('data', (data) => {
                var _a;
                const output = data.toString();
                this.logger.debug('SAM Local stdout', { output: output.trim() });
                // Check for successful startup
                if (output.includes('Running on http://') && !startupComplete) {
                    startupComplete = true;
                    this.logger.info('SAM Local API Gateway started successfully', {
                        port: this.config.port,
                        pid: (_a = this.process) === null || _a === void 0 ? void 0 : _a.pid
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
            (_b = this.process.stderr) === null || _b === void 0 ? void 0 : _b.on('data', (data) => {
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
    async stop() {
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
    async restart() {
        this.logger.info('Restarting SAM Local');
        await this.stop();
        await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
        await this.start();
    }
    /**
     * Deploy a specific function (for hot-swap)
     */
    async deployFunction(functionName) {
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
        }
        catch (error) {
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
    async getStatus() {
        var _a;
        const isRunning = this.process !== null && !this.process.killed;
        let errors = [];
        // Test connectivity if running
        if (isRunning) {
            try {
                await axios_1.default.get(`http://localhost:${this.config.port}/ping`, {
                    timeout: 5000
                });
            }
            catch (error) {
                errors.push(`SAM Local not responding: ${error.message}`);
            }
        }
        return {
            isRunning,
            pid: (_a = this.process) === null || _a === void 0 ? void 0 : _a.pid,
            port: this.config.port,
            startTime: this.startTime || undefined,
            functions: [...this.functions],
            errors
        };
    }
    /**
     * Check if SAM Local is healthy
     */
    async isHealthy() {
        try {
            const status = await this.getStatus();
            return status.isRunning && status.errors.length === 0;
        }
        catch (error) {
            return false;
        }
    }
    /**
     * Get function logs
     */
    async getFunctionLogs(functionName, lines = 100) {
        // In a real implementation, this would fetch logs from SAM Local
        // For now, return empty array
        this.logger.info('Getting function logs', { functionName, lines });
        return [];
    }
    /**
     * Invoke a function directly
     */
    async invokeFunction(functionName, payload) {
        if (!this.process) {
            throw new Error('SAM Local is not running');
        }
        this.logger.info('Invoking function directly', { functionName });
        try {
            const response = await axios_1.default.post(`http://localhost:${this.config.port}/${functionName}`, payload, {
                timeout: 30000,
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            return response.data;
        }
        catch (error) {
            this.logger.error('Function invocation failed', { functionName }, error);
            throw error;
        }
    }
    /**
     * Get configuration
     */
    getConfig() {
        return { ...this.config };
    }
    /**
     * Update configuration
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        this.logger.info('SAM Local configuration updated', this.config);
    }
}
exports.SAMLocalManager = SAMLocalManager;
// Export singleton instance
exports.samManager = new SAMLocalManager();
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic2FtLW1hbmFnZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJzYW0tbWFuYWdlci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBb0Q7QUFDcEQsdUNBQXlCO0FBQ3pCLDJDQUE2QjtBQUM3QixrREFBMEI7QUFDMUIscURBQWlEO0FBQ2pELGdEQUFtRDtBQTBCbkQsTUFBYSxlQUFlO0lBTzFCLFlBQVksTUFBMkI7UUFML0IsWUFBTyxHQUF3QixJQUFJLENBQUM7UUFDcEMsV0FBTSxHQUFHLElBQUEscUJBQVksRUFBQyxhQUFhLENBQUMsQ0FBQztRQUNyQyxjQUFTLEdBQWdCLElBQUksQ0FBQztRQUM5QixjQUFTLEdBQWEsRUFBRSxDQUFDO1FBRy9CLE1BQU0sU0FBUyxHQUFHLDhCQUFhLENBQUMsVUFBVSxFQUFFLENBQUM7UUFFN0MsSUFBSSxDQUFDLE1BQU0sR0FBRztZQUNaLFlBQVksRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxlQUFlLENBQUM7WUFDbkQsSUFBSSxFQUFFLFNBQVMsQ0FBQyxNQUFNLENBQUMsT0FBTztZQUM5QixTQUFTLEVBQUUsSUFBSTtZQUNmLFdBQVcsRUFBRSxJQUFJLENBQUMsSUFBSSxDQUFDLFNBQVMsRUFBRSxtQkFBbUIsQ0FBQztZQUN0RCxhQUFhLEVBQUUsUUFBUTtZQUN2QixHQUFHLE1BQU07U0FDVixDQUFDO1FBRUYsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJLENBQUMsK0JBQStCLEVBQUU7WUFDaEQsWUFBWSxFQUFFLElBQUksQ0FBQyxNQUFNLENBQUMsWUFBWTtZQUN0QyxJQUFJLEVBQUUsSUFBSSxDQUFDLE1BQU0sQ0FBQyxJQUFJO1lBQ3RCLFdBQVcsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLFdBQVc7U0FDckMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztJQUVEOztPQUVHO0lBQ0gsS0FBSyxDQUFDLEtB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QUFNLFFBQVEsR0FBRyxNQUFNLGVBQUssQ0FBQyxJQUFJLENBQy9CLG9CQUFvQixJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksSUFBSSxZQUFZLEVBQUUsRUFDdEQsT0FBTyxFQUNQO2dCQUNFLE9BQU8sRUFBRSxLQUFLO2dCQUNkLE9BQU8sRUFBRTtvQkFDUCxjQUFjLEVBQUUsa0JBQWtCO2lCQUNuQzthQUNGLENBQ0YsQ0FBQztZQUVGLE9BQU8sUUFBUSxDQUFDLElBQUksQ0FBQztRQUN2QixDQUFDO1FBQUMsT0FBTyxLQUFVLEVBQUUsQ0FBQztZQUNwQixJQUFJLENBQUMsTUFBTSxDQUFDLEtBQUssQ0FBQyw0QkFBNEIsRUFBRSxFQUFFLFlBQVksRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1lBQ3pFLE1BQU0sS0FBSyxDQUFDO1FBQ2QsQ0FBQztJQUNILENBQUM7SUFFRDs7T0FFRztJQUNILFNBQVM7UUFDUCxPQUFPLEVBQUUsR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFLENBQUM7SUFDNUIsQ0FBQztJQUVEOztPQUVHO0lBQ0gsWUFBWSxDQUFDLFNBQTZCO1FBQ3hDLElBQUksQ0FBQyxNQUFNLEdBQUcsRUFBRSxHQUFHLElBQUksQ0FBQyxNQUFNLEVBQUUsR0FBRyxTQUFTLEVBQUUsQ0FBQztRQUMvQyxJQUFJLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQyxpQ0FBaUMsRUFBRSxJQUFJLENBQUMsTUFBTSxDQUFDLENBQUM7SUFDbkUsQ0FBQztDQUNGO0FBN1VELDBDQTZVQztBQUVELDRCQUE0QjtBQUNmLFFBQUEsVUFBVSxHQUFHLElBQUksZUFBZSxFQUFFLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBzcGF3biwgQ2hpbGRQcm9jZXNzIH0gZnJvbSAnY2hpbGRfcHJvY2Vzcyc7XG5pbXBvcnQgKiBhcyBmcyBmcm9tICdmcyc7XG5pbXBvcnQgKiBhcyBwYXRoIGZyb20gJ3BhdGgnO1xuaW1wb3J0IGF4aW9zIGZyb20gJ2F4aW9zJztcbmltcG9ydCB7IGNvbmZpZ01hbmFnZXIgfSBmcm9tICcuL2NvbmZpZy1tYW5hZ2VyJztcbmltcG9ydCB7IGNyZWF0ZUxvZ2dlciB9IGZyb20gJy4uLy4uL3NoYXJlZC9sb2dnZXInO1xuXG5leHBvcnQgaW50ZXJmYWNlIFNBTUNvbmZpZyB7XG4gIHRlbXBsYXRlUGF0aDogc3RyaW5nO1xuICBwb3J0OiBudW1iZXI7XG4gIGRlYnVnUG9ydD86IG51bWJlcjtcbiAgZW52VmFyc0ZpbGU/OiBzdHJpbmc7XG4gIGRvY2tlck5ldHdvcms/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgU0FNU3RhdHVzIHtcbiAgaXNSdW5uaW5nOiBib29sZWFuO1xuICBwaWQ/OiBudW1iZXI7XG4gIHBvcnQ6IG51bWJlcjtcbiAgc3RhcnRUaW1lPzogRGF0ZTtcbiAgZnVuY3Rpb25zOiBzdHJpbmdbXTtcbiAgZXJyb3JzOiBzdHJpbmdbXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBGdW5jdGlvbkRlcGxveW1lbnQge1xuICBmdW5jdGlvbk5hbWU6IHN0cmluZztcbiAgc3VjY2VzczogYm9vbGVhbjtcbiAgZXJyb3I/OiBzdHJpbmc7XG4gIGRlcGxveVRpbWU6IG51bWJlcjtcbn1cblxuZXhwb3J0IGNsYXNzIFNBTUxvY2FsTWFuYWdlciB7XG4gIHByaXZhdGUgY29uZmlnOiBTQU1Db25maWc7XG4gIHByaXZhdGUgcHJvY2VzczogQ2hpbGRQcm9jZXNzIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbG9nZ2VyID0gY3JlYXRlTG9nZ2VyKCdzYW0tbWFuYWdlcicpO1xuICBwcml2YXRlIHN0YXJ0VGltZTogRGF0ZSB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGZ1bmN0aW9uczogc3RyaW5nW10gPSBbXTtcblxuICBjb25zdHJ1Y3Rvcihjb25maWc/OiBQYXJ0aWFsPFNBTUNvbmZpZz4pIHtcbiAgICBjb25zdCBhcHBDb25maWcgPSBjb25maWdNYW5hZ2VyLmxvYWRDb25maWcoKTtcbiAgICBcbiAgICB0aGlzLmNvbmZpZyA9IHtcbiAgICAgIHRlbXBsYXRlUGF0aDogcGF0aC5qb2luKF9fZGlybmFtZSwgJ3RlbXBsYXRlLnlhbWwnKSxcbiAgICAgIHBvcnQ6IGFwcENvbmZpZy5zZXJ2ZXIuc2FtUG9ydCxcbiAgICAgIGRlYnVnUG9ydDogNTg1OCxcbiAgICAgIGVudlZhcnNGaWxlOiBwYXRoLmpvaW4oX19kaXJuYW1lLCAnc2FtLWVudi12YXJzLmpzb24nKSxcbiAgICAgIGRvY2tlck5ldHdvcms6ICdicmlkZ2UnLFxuICAgICAgLi4uY29uZmlnXG4gICAgfTtcblxuICAgIHRoaXMubG9nZ2VyLmluZm8oJ1NBTSBMb2NhbCBNYW5hZ2VyIGluaXRpYWxpemVkJywge1xuICAgICAgdGVtcGxhdGVQYXRoOiB0aGlzLmNvbmZpZy50ZW1wbGF0ZVBhdGgsXG4gICAgICBwb3J0OiB0aGlzLmNvbmZpZy5wb3J0LFxuICAgICAgZW52VmFyc0ZpbGU6IHRoaXMuY29uZmlnLmVudlZhcnNGaWxlXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogU3RhcnQgU0FNIExvY2FsIEFQSSBHYXRld2F5XG4gICAqL1xuICBhc3luYyBzdGFydCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5wcm9jZXNzKSB7XG4gICAgICB0aGlzLmxvZ2dlci53YXJuKCdTQU0gTG9jYWwgaXMgYWxyZWFkeSBydW5uaW5nJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgdGVtcGxhdGUgZXhpc3RzXG4gICAgaWYgKCFmcy5leGlzdHNTeW5jKHRoaXMuY29uZmlnLnRlbXBsYXRlUGF0aCkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgU0FNIHRlbXBsYXRlIG5vdCBmb3VuZDogJHt0aGlzLmNvbmZpZy50ZW1wbGF0ZVBhdGh9YCk7XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgZW52aXJvbm1lbnQgZmlsZSBleGlzdHNcbiAgICBpZiAodGhpcy5jb25maWcuZW52VmFyc0ZpbGUgJiYgIWZzLmV4aXN0c1N5bmModGhpcy5jb25maWcuZW52VmFyc0ZpbGUpKSB7XG4gICAgICB0aGlzLmxvZ2dlci53YXJuKCdFbnZpcm9ubWVudCBmaWxlIG5vdCBmb3VuZCwgY29udGludWluZyB3aXRob3V0IGl0Jywge1xuICAgICAgICBlbnZWYXJzRmlsZTogdGhpcy5jb25maWcuZW52VmFyc0ZpbGVcbiAgICAgIH0pO1xuICAgICAgdGhpcy5jb25maWcuZW52VmFyc0ZpbGUgPSB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnU3RhcnRpbmcgU0FNIExvY2FsIEFQSSBHYXRld2F5Jywge1xuICAgICAgcG9ydDogdGhpcy5jb25maWcucG9ydCxcbiAgICAgIHRlbXBsYXRlOiB0aGlzLmNvbmZpZy50ZW1wbGF0ZVBhdGhcbiAgICB9KTtcblxuICAgIGNvbnN0IGFyZ3MgPSBbXG4gICAgICAnbG9jYWwnLFxuICAgICAgJ3N0YXJ0LWFwaScsXG4gICAgICAnLS10ZW1wbGF0ZS1maWxlJywgdGhpcy5jb25maWcudGVtcGxhdGVQYXRoLFxuICAgICAgJy0tcG9ydCcsIHRoaXMuY29uZmlnLnBvcnQudG9TdHJpbmcoKSxcbiAgICAgICctLWhvc3QnLCAnMC4wLjAuMCcsXG4gICAgICAnLS1kb2NrZXItbmV0d29yaycsIHRoaXMuY29uZmlnLmRvY2tlck5ldHdvcmsgfHwgJ2JyaWRnZSdcbiAgICBdO1xuXG4gICAgLy8gQWRkIGVudmlyb25tZW50IHZhcmlhYmxlcyBmaWxlIGlmIHNwZWNpZmllZFxuICAgIGlmICh0aGlzLmNvbmZpZy5lbnZWYXJzRmlsZSkge1xuICAgICAgYXJncy5wdXNoKCctLWVudi12YXJzJywgdGhpcy5jb25maWcuZW52VmFyc0ZpbGUpO1xuICAgIH1cblxuICAgIC8vIEFkZCBkZWJ1ZyBwb3J0IGlmIHNwZWNpZmllZFxuICAgIGlmICh0aGlzLmNvbmZpZy5kZWJ1Z1BvcnQpIHtcbiAgICAgIGFyZ3MucHVzaCgnLS1kZWJ1Zy1wb3J0JywgdGhpcy5jb25maWcuZGVidWdQb3J0LnRvU3RyaW5nKCkpO1xuICAgIH1cblxuICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICB0aGlzLnByb2Nlc3MgPSBzcGF3bignc2FtJywgYXJncywge1xuICAgICAgICBzdGRpbzogWydwaXBlJywgJ3BpcGUnLCAncGlwZSddLFxuICAgICAgICBlbnY6IHtcbiAgICAgICAgICAuLi5wcm9jZXNzLmVudixcbiAgICAgICAgICBET0NLRVJfSE9TVDogcHJvY2Vzcy5lbnYuRE9DS0VSX0hPU1QgfHwgJ3VuaXg6Ly8vdmFyL3J1bi9kb2NrZXIuc29jaydcbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMuc3RhcnRUaW1lID0gbmV3IERhdGUoKTtcbiAgICAgIGxldCBzdGFydHVwQ29tcGxldGUgPSBmYWxzZTtcblxuICAgICAgLy8gSGFuZGxlIHByb2Nlc3Mgb3V0cHV0XG4gICAgICB0aGlzLnByb2Nlc3Muc3Rkb3V0Py5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgICAgY29uc3Qgb3V0cHV0ID0gZGF0YS50b1N0cmluZygpO1xuICAgICAgICB0aGlzLmxvZ2dlci5kZWJ1ZygnU0FNIExvY2FsIHN0ZG91dCcsIHsgb3V0cHV0OiBvdXRwdXQudHJpbSgpIH0pO1xuXG4gICAgICAgIC8vIENoZWNrIGZvciBzdWNjZXNzZnVsIHN0YXJ0dXBcbiAgICAgICAgaWYgKG91dHB1dC5pbmNsdWRlcygnUnVubmluZyBvbiBodHRwOi8vJykgJiYgIXN0YXJ0dXBDb21wbGV0ZSkge1xuICAgICAgICAgIHN0YXJ0dXBDb21wbGV0ZSA9IHRydWU7XG4gICAgICAgICAgdGhpcy5sb2dnZXIuaW5mbygnU0FNIExvY2FsIEFQSSBHYXRld2F5IHN0YXJ0ZWQgc3VjY2Vzc2Z1bGx5Jywge1xuICAgICAgICAgICAgcG9ydDogdGhpcy5jb25maWcucG9ydCxcbiAgICAgICAgICAgIHBpZDogdGhpcy5wcm9jZXNzPy5waWRcbiAgICAgICAgICB9KTtcbiAgICAgICAgICByZXNvbHZlKCk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBFeHRyYWN0IGZ1bmN0aW9uIG5hbWVzIGZyb20gb3V0cHV0XG4gICAgICAgIGNvbnN0IGZ1bmN0aW9uTWF0Y2ggPSBvdXRwdXQubWF0Y2goL01vdW50aW5nIChcXHcrKSBhdC9nKTtcbiAgICAgICAgaWYgKGZ1bmN0aW9uTWF0Y2gpIHtcbiAgICAgICAgICBmdW5jdGlvbk1hdGNoLmZvckVhY2gobWF0Y2ggPT4ge1xuICAgICAgICAgICAgY29uc3QgZnVuY3Rpb25OYW1lID0gbWF0Y2gucmVwbGFjZSgnTW91bnRpbmcgJywgJycpLnJlcGxhY2UoJyBhdCcsICcnKTtcbiAgICAgICAgICAgIGlmICghdGhpcy5mdW5jdGlvbnMuaW5jbHVkZXMoZnVuY3Rpb25OYW1lKSkge1xuICAgICAgICAgICAgICB0aGlzLmZ1bmN0aW9ucy5wdXNoKGZ1bmN0aW9uTmFtZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICB0aGlzLnByb2Nlc3Muc3RkZXJyPy5vbignZGF0YScsIChkYXRhOiBCdWZmZXIpID0+IHtcbiAgICAgICAgY29uc3QgZXJyb3IgPSBkYXRhLnRvU3RyaW5nKCk7XG4gICAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdTQU0gTG9jYWwgc3RkZXJyJywgeyBlcnJvcjogZXJyb3IudHJpbSgpIH0pO1xuXG4gICAgICAgIC8vIENoZWNrIGZvciBzdGFydHVwIGVycm9yc1xuICAgICAgICBpZiAoZXJyb3IuaW5jbHVkZXMoJ0Vycm9yOicpIHx8IGVycm9yLmluY2x1ZGVzKCdFeGNlcHRpb246JykpIHtcbiAgICAgICAgICBpZiAoIXN0YXJ0dXBDb21wbGV0ZSkge1xuICAgICAgICAgICAgc3RhcnR1cENvbXBsZXRlID0gdHJ1ZTtcbiAgICAgICAgICAgIHJlamVjdChuZXcgRXJyb3IoYFNBTSBMb2NhbCBzdGFydHVwIGZhaWxlZDogJHtlcnJvci50cmltKCl9YCkpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfSk7XG5cbiAgICAgIHRoaXMucHJvY2Vzcy5vbignZXJyb3InLCAoZXJyb3IpID0+IHtcbiAgICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ1NBTSBMb2NhbCBwcm9jZXNzIGVycm9yJywge30sIGVycm9yKTtcbiAgICAgICAgaWYgKCFzdGFydHVwQ29tcGxldGUpIHtcbiAgICAgICAgICBzdGFydHVwQ29tcGxldGUgPSB0cnVlO1xuICAgICAgICAgIHJlamVjdChlcnJvcik7XG4gICAgICAgIH1cbiAgICAgIH0pO1xuXG4gICAgICB0aGlzLnByb2Nlc3Mub24oJ2V4aXQnLCAoY29kZSwgc2lnbmFsKSA9PiB7XG4gICAgICAgIHRoaXMubG9nZ2VyLmluZm8oJ1NBTSBMb2NhbCBwcm9jZXNzIGV4aXRlZCcsIHsgY29kZSwgc2lnbmFsIH0pO1xuICAgICAgICB0aGlzLnByb2Nlc3MgPSBudWxsO1xuICAgICAgICB0aGlzLnN0YXJ0VGltZSA9IG51bGw7XG4gICAgICAgIHRoaXMuZnVuY3Rpb25zID0gW107XG4gICAgICB9KTtcblxuICAgICAgLy8gU2V0IHRpbWVvdXQgZm9yIHN0YXJ0dXBcbiAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICBpZiAoIXN0YXJ0dXBDb21wbGV0ZSkge1xuICAgICAgICAgIHN0YXJ0dXBDb21wbGV0ZSA9IHRydWU7XG4gICAgICAgICAgcmVqZWN0KG5ldyBFcnJvcignU0FNIExvY2FsIHN0YXJ0dXAgdGltZW91dCcpKTtcbiAgICAgICAgfVxuICAgICAgfSwgNjAwMDApOyAvLyA2MCBzZWNvbmQgdGltZW91dFxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0b3AgU0FNIExvY2FsXG4gICAqL1xuICBhc3luYyBzdG9wKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmICghdGhpcy5wcm9jZXNzKSB7XG4gICAgICB0aGlzLmxvZ2dlci53YXJuKCdTQU0gTG9jYWwgaXMgbm90IHJ1bm5pbmcnKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdTdG9wcGluZyBTQU0gTG9jYWwnLCB7IHBpZDogdGhpcy5wcm9jZXNzLnBpZCB9KTtcblxuICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSkgPT4ge1xuICAgICAgaWYgKCF0aGlzLnByb2Nlc3MpIHtcbiAgICAgICAgcmVzb2x2ZSgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIHRoaXMucHJvY2Vzcy5vbignZXhpdCcsICgpID0+IHtcbiAgICAgICAgdGhpcy5sb2dnZXIuaW5mbygnU0FNIExvY2FsIHN0b3BwZWQgc3VjY2Vzc2Z1bGx5Jyk7XG4gICAgICAgIHRoaXMucHJvY2VzcyA9IG51bGw7XG4gICAgICAgIHRoaXMuc3RhcnRUaW1lID0gbnVsbDtcbiAgICAgICAgdGhpcy5mdW5jdGlvbnMgPSBbXTtcbiAgICAgICAgcmVzb2x2ZSgpO1xuICAgICAgfSk7XG5cbiAgICAgIC8vIFRyeSBncmFjZWZ1bCBzaHV0ZG93biBmaXJzdFxuICAgICAgdGhpcy5wcm9jZXNzLmtpbGwoJ1NJR1RFUk0nKTtcblxuICAgICAgLy8gRm9yY2Uga2lsbCBhZnRlciAxMCBzZWNvbmRzXG4gICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgaWYgKHRoaXMucHJvY2Vzcykge1xuICAgICAgICAgIHRoaXMubG9nZ2VyLndhcm4oJ0ZvcmNlIGtpbGxpbmcgU0FNIExvY2FsIHByb2Nlc3MnKTtcbiAgICAgICAgICB0aGlzLnByb2Nlc3Mua2lsbCgnU0lHS0lMTCcpO1xuICAgICAgICB9XG4gICAgICB9LCAxMDAwMCk7XG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogUmVzdGFydCBTQU0gTG9jYWxcbiAgICovXG4gIGFzeW5jIHJlc3RhcnQoKTogUHJvbWlzZTx2b2lkPiB7XG4gICAgdGhpcy5sb2dnZXIuaW5mbygnUmVzdGFydGluZyBTQU0gTG9jYWwnKTtcbiAgICBhd2FpdCB0aGlzLnN0b3AoKTtcbiAgICBhd2FpdCBuZXcgUHJvbWlzZShyZXNvbHZlID0+IHNldFRpbWVvdXQocmVzb2x2ZSwgMjAwMCkpOyAvLyBXYWl0IDIgc2Vjb25kc1xuICAgIGF3YWl0IHRoaXMuc3RhcnQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXBsb3kgYSBzcGVjaWZpYyBmdW5jdGlvbiAoZm9yIGhvdC1zd2FwKVxuICAgKi9cbiAgYXN5bmMgZGVwbG95RnVuY3Rpb24oZnVuY3Rpb25OYW1lOiBzdHJpbmcpOiBQcm9taXNlPEZ1bmN0aW9uRGVwbG95bWVudD4ge1xuICAgIGNvbnN0IHN0YXJ0VGltZSA9IERhdGUubm93KCk7XG4gICAgXG4gICAgdGhpcy5sb2dnZXIuaW5mbygnRGVwbG95aW5nIGZ1bmN0aW9uJywgeyBmdW5jdGlvbk5hbWUgfSk7XG5cbiAgICB0cnkge1xuICAgICAgLy8gRm9yIFNBTSBMb2NhbCwgd2UgbmVlZCB0byByZXN0YXJ0IHRoZSBlbnRpcmUgc2VydmljZVxuICAgICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB0aGlzIHdvdWxkIGJlIG1vcmUgc29waGlzdGljYXRlZFxuICAgICAgYXdhaXQgdGhpcy5yZXN0YXJ0KCk7XG4gICAgICBcbiAgICAgIGNvbnN0IGRlcGxveVRpbWUgPSBEYXRlLm5vdygpIC0gc3RhcnRUaW1lO1xuICAgICAgXG4gICAgICB0aGlzLmxvZ2dlci5pbmZvKCdGdW5jdGlvbiBkZXBsb3llZCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICAgIGZ1bmN0aW9uTmFtZSxcbiAgICAgICAgZGVwbG95VGltZTogYCR7ZGVwbG95VGltZX1tc2BcbiAgICAgIH0pO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgIGRlcGxveVRpbWVcbiAgICAgIH07XG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgY29uc3QgZGVwbG95VGltZSA9IERhdGUubm93KCkgLSBzdGFydFRpbWU7XG4gICAgICBcbiAgICAgIHRoaXMubG9nZ2VyLmVycm9yKCdGdW5jdGlvbiBkZXBsb3ltZW50IGZhaWxlZCcsIHtcbiAgICAgICAgZnVuY3Rpb25OYW1lLFxuICAgICAgICBkZXBsb3lUaW1lOiBgJHtkZXBsb3lUaW1lfW1zYFxuICAgICAgfSwgZXJyb3IpO1xuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBmdW5jdGlvbk5hbWUsXG4gICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICBlcnJvcjogZXJyb3IubWVzc2FnZSxcbiAgICAgICAgZGVwbG95VGltZVxuICAgICAgfTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0IFNBTSBMb2NhbCBzdGF0dXNcbiAgICovXG4gIGFzeW5jIGdldFN0YXR1cygpOiBQcm9taXNlPFNBTVN0YXR1cz4ge1xuICAgIGNvbnN0IGlzUnVubmluZyA9IHRoaXMucHJvY2VzcyAhPT0gbnVsbCAmJiAhdGhpcy5wcm9jZXNzLmtpbGxlZDtcbiAgICBcbiAgICBsZXQgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuICAgIFxuICAgIC8vIFRlc3QgY29ubmVjdGl2aXR5IGlmIHJ1bm5pbmdcbiAgICBpZiAoaXNSdW5uaW5nKSB7XG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCBheGlvcy5nZXQoYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5wb3J0fS9waW5nYCwge1xuICAgICAgICAgIHRpbWVvdXQ6IDUwMDBcbiAgICAgICAgfSk7XG4gICAgICB9IGNhdGNoIChlcnJvcjogYW55KSB7XG4gICAgICAgIGVycm9ycy5wdXNoKGBTQU0gTG9jYWwgbm90IHJlc3BvbmRpbmc6ICR7ZXJyb3IubWVzc2FnZX1gKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgaXNSdW5uaW5nLFxuICAgICAgcGlkOiB0aGlzLnByb2Nlc3M/LnBpZCxcbiAgICAgIHBvcnQ6IHRoaXMuY29uZmlnLnBvcnQsXG4gICAgICBzdGFydFRpbWU6IHRoaXMuc3RhcnRUaW1lIHx8IHVuZGVmaW5lZCxcbiAgICAgIGZ1bmN0aW9uczogWy4uLnRoaXMuZnVuY3Rpb25zXSxcbiAgICAgIGVycm9yc1xuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgU0FNIExvY2FsIGlzIGhlYWx0aHlcbiAgICovXG4gIGFzeW5jIGlzSGVhbHRoeSgpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgICB0cnkge1xuICAgICAgY29uc3Qgc3RhdHVzID0gYXdhaXQgdGhpcy5nZXRTdGF0dXMoKTtcbiAgICAgIHJldHVybiBzdGF0dXMuaXNSdW5uaW5nICYmIHN0YXR1cy5lcnJvcnMubGVuZ3RoID09PSAwO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBmdW5jdGlvbiBsb2dzXG4gICAqL1xuICBhc3luYyBnZXRGdW5jdGlvbkxvZ3MoZnVuY3Rpb25OYW1lOiBzdHJpbmcsIGxpbmVzOiBudW1iZXIgPSAxMDApOiBQcm9taXNlPHN0cmluZ1tdPiB7XG4gICAgLy8gSW4gYSByZWFsIGltcGxlbWVudGF0aW9uLCB0aGlzIHdvdWxkIGZldGNoIGxvZ3MgZnJvbSBTQU0gTG9jYWxcbiAgICAvLyBGb3Igbm93LCByZXR1cm4gZW1wdHkgYXJyYXlcbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdHZXR0aW5nIGZ1bmN0aW9uIGxvZ3MnLCB7IGZ1bmN0aW9uTmFtZSwgbGluZXMgfSk7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEludm9rZSBhIGZ1bmN0aW9uIGRpcmVjdGx5XG4gICAqL1xuICBhc3luYyBpbnZva2VGdW5jdGlvbihmdW5jdGlvbk5hbWU6IHN0cmluZywgcGF5bG9hZDogYW55KTogUHJvbWlzZTxhbnk+IHtcbiAgICBpZiAoIXRoaXMucHJvY2Vzcykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdTQU0gTG9jYWwgaXMgbm90IHJ1bm5pbmcnKTtcbiAgICB9XG5cbiAgICB0aGlzLmxvZ2dlci5pbmZvKCdJbnZva2luZyBmdW5jdGlvbiBkaXJlY3RseScsIHsgZnVuY3Rpb25OYW1lIH0pO1xuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYXhpb3MucG9zdChcbiAgICAgICAgYGh0dHA6Ly9sb2NhbGhvc3Q6JHt0aGlzLmNvbmZpZy5wb3J0fS8ke2Z1bmN0aW9uTmFtZX1gLFxuICAgICAgICBwYXlsb2FkLFxuICAgICAgICB7XG4gICAgICAgICAgdGltZW91dDogMzAwMDAsXG4gICAgICAgICAgaGVhZGVyczoge1xuICAgICAgICAgICAgJ0NvbnRlbnQtVHlwZSc6ICdhcHBsaWNhdGlvbi9qc29uJ1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgKTtcblxuICAgICAgcmV0dXJuIHJlc3BvbnNlLmRhdGE7XG4gICAgfSBjYXRjaCAoZXJyb3I6IGFueSkge1xuICAgICAgdGhpcy5sb2dnZXIuZXJyb3IoJ0Z1bmN0aW9uIGludm9jYXRpb24gZmFpbGVkJywgeyBmdW5jdGlvbk5hbWUgfSwgZXJyb3IpO1xuICAgICAgdGhyb3cgZXJyb3I7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjb25maWd1cmF0aW9uXG4gICAqL1xuICBnZXRDb25maWcoKTogU0FNQ29uZmlnIHtcbiAgICByZXR1cm4geyAuLi50aGlzLmNvbmZpZyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZSBjb25maWd1cmF0aW9uXG4gICAqL1xuICB1cGRhdGVDb25maWcobmV3Q29uZmlnOiBQYXJ0aWFsPFNBTUNvbmZpZz4pOiB2b2lkIHtcbiAgICB0aGlzLmNvbmZpZyA9IHsgLi4udGhpcy5jb25maWcsIC4uLm5ld0NvbmZpZyB9O1xuICAgIHRoaXMubG9nZ2VyLmluZm8oJ1NBTSBMb2NhbCBjb25maWd1cmF0aW9uIHVwZGF0ZWQnLCB0aGlzLmNvbmZpZyk7XG4gIH1cbn1cblxuLy8gRXhwb3J0IHNpbmdsZXRvbiBpbnN0YW5jZVxuZXhwb3J0IGNvbnN0IHNhbU1hbmFnZXIgPSBuZXcgU0FNTG9jYWxNYW5hZ2VyKCk7Il19