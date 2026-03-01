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
Object.defineProperty(exports, "__esModule", { value: true });
exports.configManager = exports.ConfigManager = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const dotenv = __importStar(require("dotenv"));
const events_1 = require("events");
class ConfigManager extends events_1.EventEmitter {
    constructor(environment = 'local') {
        super();
        this.config = null;
        this.configOverrides = new Map();
        this.watchers = [];
        this.isWatching = false;
        this.environment = environment;
        this.configDir = path.join(__dirname, 'config');
    }
    /**
     * Load configuration for the current environment
     */
    loadConfig() {
        if (this.config) {
            return this.config;
        }
        const mergeResult = this.mergeConfigurations();
        this.config = mergeResult.config;
        // Apply any manual overrides
        this.applyOverrides();
        // Validate configuration
        const validation = this.validateConfig();
        if (!validation.isValid) {
            throw new Error(`Configuration validation failed: ${validation.errors.join(', ')}`);
        }
        // Log configuration loading info
        console.log(`Configuration loaded for environment: ${this.environment}`);
        if (mergeResult.overrides.length > 0) {
            console.log(`Applied ${mergeResult.overrides.length} configuration overrides`);
        }
        if (mergeResult.conflicts.length > 0) {
            console.warn(`Configuration conflicts detected: ${mergeResult.conflicts.join(', ')}`);
        }
        return this.config;
    }
    /**
     * Reload configuration from files
     */
    reloadConfig() {
        this.config = null;
        this.clearEnvironmentVariables();
        return this.loadConfig();
    }
    /**
     * Merge configurations from multiple sources
     */
    mergeConfigurations() {
        const overrides = [];
        const conflicts = [];
        // Store original env vars to detect conflicts
        const originalEnv = { ...process.env };
        // Load shared configuration first
        const sharedConfigPath = path.join(this.configDir, 'shared.env');
        if (fs.existsSync(sharedConfigPath)) {
            const sharedConfig = dotenv.parse(fs.readFileSync(sharedConfigPath));
            this.loadConfigFile(sharedConfig, 'shared.env', overrides, conflicts, originalEnv);
        }
        // Load environment-specific configuration
        const envConfigPath = path.join(this.configDir, `${this.environment}.env`);
        if (fs.existsSync(envConfigPath)) {
            const envConfig = dotenv.parse(fs.readFileSync(envConfigPath));
            this.loadConfigFile(envConfig, `${this.environment}.env`, overrides, conflicts, originalEnv);
        }
        // Build configuration object
        const config = this.buildConfigFromEnv();
        return { config, overrides, conflicts };
    }
    /**
     * Load configuration from a file and track overrides
     */
    loadConfigFile(configData, filename, overrides, conflicts, originalEnv) {
        for (const [key, value] of Object.entries(configData)) {
            const existingValue = process.env[key];
            const originalValue = originalEnv[key];
            if (existingValue && existingValue !== value && originalValue !== existingValue) {
                conflicts.push(`${key} (${filename} vs existing)`);
            }
            process.env[key] = value;
            overrides.push({
                key,
                value,
                source: 'file'
            });
        }
    }
    /**
     * Apply manual configuration overrides
     */
    applyOverrides() {
        if (!this.config)
            return;
        for (const [key, override] of this.configOverrides) {
            this.setNestedValue(this.config, key, override.value);
        }
    }
    /**
     * Set a nested value in the configuration object
     */
    setNestedValue(obj, path, value) {
        const keys = path.split('.');
        let current = obj;
        for (let i = 0; i < keys.length - 1; i++) {
            const key = keys[i];
            if (!(key in current)) {
                current[key] = {};
            }
            current = current[key];
        }
        current[keys[keys.length - 1]] = value;
    }
    /**
     * Clear environment variables loaded from config files
     */
    clearEnvironmentVariables() {
        // Only clear variables that were loaded from config files
        const configFiles = ['shared.env', `${this.environment}.env`];
        for (const filename of configFiles) {
            const configPath = path.join(this.configDir, filename);
            if (fs.existsSync(configPath)) {
                const configData = dotenv.parse(fs.readFileSync(configPath));
                for (const key of Object.keys(configData)) {
                    delete process.env[key];
                }
            }
        }
    }
    /**
     * Validate the current configuration
     */
    validateConfig() {
        const errors = [];
        const warnings = [];
        if (!this.config) {
            errors.push('Configuration not loaded');
            return { isValid: false, errors, warnings };
        }
        // Validate using schema-based validation
        this.validateConfigSchema(this.config, errors, warnings);
        // Validate business rules
        this.validateBusinessRules(this.config, errors, warnings);
        // Validate environment-specific rules
        this.validateEnvironmentRules(this.config, errors, warnings);
        return {
            isValid: errors.length === 0,
            errors,
            warnings
        };
    }
    /**
     * Validate configuration against schema
     */
    validateConfigSchema(config, errors, warnings) {
        // Validate required fields
        const requiredFields = [
            'name',
            'dynamodbEndpoint',
            'lambdaTimeout',
            'logLevel'
        ];
        for (const field of requiredFields) {
            if (!config[field]) {
                errors.push(`Missing required field: ${field}`);
            }
        }
        // Validate nested required fields
        const nestedRequiredFields = [
            { path: 'server.proxyPort', type: 'number' },
            { path: 'server.samPort', type: 'number' },
            { path: 'server.apiExplorerPort', type: 'number' },
            { path: 'server.dynamoPort', type: 'number' },
            { path: 'database.endpoint', type: 'string' },
            { path: 'database.region', type: 'string' },
            { path: 'logging.level', type: 'string' },
            { path: 'logging.logDirectory', type: 'string' }
        ];
        for (const field of nestedRequiredFields) {
            const value = this.get(field.path);
            if (value === undefined || value === null) {
                errors.push(`Missing required field: ${field.path}`);
            }
            else if (typeof value !== field.type) {
                errors.push(`Invalid type for ${field.path}: expected ${field.type}, got ${typeof value}`);
            }
        }
        // Validate table names
        const tableNames = Object.values(config.tables);
        if (tableNames.length === 0) {
            errors.push('No table names configured');
        }
        for (const [key, tableName] of Object.entries(config.tables)) {
            if (!tableName || typeof tableName !== 'string') {
                errors.push(`Invalid table name for ${key}: ${tableName}`);
            }
            else if (!/^[a-zA-Z0-9_-]+$/.test(tableName)) {
                warnings.push(`Table name ${tableName} contains special characters`);
            }
        }
    }
    /**
     * Validate business rules
     */
    validateBusinessRules(config, errors, warnings) {
        // Validate server ports
        const ports = [
            config.server.proxyPort,
            config.server.samPort,
            config.server.apiExplorerPort,
            config.server.dynamoPort
        ];
        const uniquePorts = new Set(ports);
        if (uniquePorts.size !== ports.length) {
            errors.push('Server ports must be unique');
        }
        // Validate port ranges
        for (const port of ports) {
            if (port < 1 || port > 65535) {
                errors.push(`Invalid port number: ${port}`);
            }
            else if (port < 1024) {
                warnings.push(`Port ${port} requires elevated privileges`);
            }
        }
        // Validate log level
        const validLogLevels = ['debug', 'info', 'warn', 'error'];
        if (!validLogLevels.includes(config.logging.level)) {
            errors.push(`Invalid log level: ${config.logging.level}. Valid values: ${validLogLevels.join(', ')}`);
        }
        // Validate timeouts
        if (config.lambdaTimeout < 1 || config.lambdaTimeout > 900) {
            errors.push(`Lambda timeout must be between 1 and 900 seconds, got: ${config.lambdaTimeout}`);
        }
        if (config.build.buildTimeout < 10) {
            warnings.push(`Build timeout ${config.build.buildTimeout}s may be too short`);
        }
        if (config.testing.validationTimeout < 5) {
            warnings.push(`Validation timeout ${config.testing.validationTimeout}s may be too short`);
        }
        // Validate endpoints
        if (config.dynamodbEndpoint && !this.isValidUrl(config.dynamodbEndpoint)) {
            errors.push(`Invalid DynamoDB endpoint URL: ${config.dynamodbEndpoint}`);
        }
        if (config.apiGatewayEndpoint && !this.isValidUrl(config.apiGatewayEndpoint)) {
            errors.push(`Invalid API Gateway endpoint URL: ${config.apiGatewayEndpoint}`);
        }
    }
    /**
     * Validate environment-specific rules
     */
    validateEnvironmentRules(config, errors, warnings) {
        switch (this.environment) {
            case 'local':
                this.validateLocalEnvironment(config, errors, warnings);
                break;
            case 'test':
                this.validateTestEnvironment(config, errors, warnings);
                break;
            case 'aws':
                this.validateAwsEnvironment(config, errors, warnings);
                break;
        }
    }
    /**
     * Validate local environment specific rules
     */
    validateLocalEnvironment(config, errors, warnings) {
        if (!config.build.hotSwapEnabled) {
            warnings.push('Hot swap is disabled in local environment');
        }
        if (!config.build.watchMode) {
            warnings.push('Watch mode is disabled in local environment');
        }
        if (config.logging.level === 'error') {
            warnings.push('Log level is set to error in local environment - consider using debug or info');
        }
    }
    /**
     * Validate test environment specific rules
     */
    validateTestEnvironment(config, errors, warnings) {
        if (config.build.hotSwapEnabled) {
            warnings.push('Hot swap should be disabled in test environment');
        }
        if (config.logging.enableFileLogging && config.logging.logDirectory === './logs') {
            warnings.push('Test environment should use separate log directory');
        }
    }
    /**
     * Validate AWS environment specific rules
     */
    validateAwsEnvironment(config, errors, warnings) {
        if (config.build.hotSwapEnabled) {
            errors.push('Hot swap must be disabled in AWS environment');
        }
        if (config.build.watchMode) {
            errors.push('Watch mode must be disabled in AWS environment');
        }
        if (config.logging.level === 'debug') {
            warnings.push('Debug logging in AWS environment may impact performance');
        }
    }
    /**
     * Check if a string is a valid URL
     */
    isValidUrl(url) {
        try {
            new URL(url);
            return true;
        }
        catch (_a) {
            return false;
        }
    }
    /**
     * Detect missing configuration and provide suggestions
     */
    detectMissingConfiguration() {
        const suggestions = [];
        if (!this.config) {
            suggestions.push('Configuration not loaded - call loadConfig() first');
            return suggestions;
        }
        // Check for common missing configurations
        const commonConfigs = [
            { key: 'database.accessKeyId', message: 'AWS credentials not configured' },
            { key: 'database.secretAccessKey', message: 'AWS secret key not configured' },
            { key: 'logging.logDirectory', message: 'Log directory not specified' }
        ];
        for (const config of commonConfigs) {
            const value = this.get(config.key);
            if (!value || value === 'local' || value === 'test') {
                suggestions.push(config.message);
            }
        }
        // Environment-specific suggestions
        if (this.environment === 'local') {
            if (!this.get('build.watchMode')) {
                suggestions.push('Consider enabling watch mode for local development');
            }
            if (!this.get('testing.autoValidation')) {
                suggestions.push('Consider enabling auto validation for local development');
            }
        }
        return suggestions;
    }
    /**
     * Get table names mapping
     */
    getTableNames() {
        if (!this.config) {
            throw new Error('Configuration not loaded');
        }
        return this.config.tables;
    }
    /**
     * Get database configuration
     */
    getDatabaseConfig() {
        if (!this.config) {
            throw new Error('Configuration not loaded');
        }
        return this.config.database;
    }
    /**
     * Get current environment name
     */
    getEnvironment() {
        return this.environment;
    }
    /**
     * Check if running in local development mode
     */
    isLocal() {
        return this.environment === 'local';
    }
    /**
     * Check if running in test mode
     */
    isTest() {
        return this.environment === 'test';
    }
    /**
     * Get configuration value by key with optional default
     */
    get(key, defaultValue) {
        if (!this.config) {
            throw new Error('Configuration not loaded');
        }
        const keys = key.split('.');
        let value = this.config;
        for (const k of keys) {
            value = value === null || value === void 0 ? void 0 : value[k];
            if (value === undefined) {
                break;
            }
        }
        return value !== undefined ? value : defaultValue;
    }
    /**
     * Set configuration override
     */
    setOverride(key, value, source = 'override') {
        this.configOverrides.set(key, { key, value, source });
        // Apply immediately if config is loaded
        if (this.config) {
            this.setNestedValue(this.config, key, value);
            this.emit('configChanged', { key, value, source });
        }
    }
    /**
     * Remove configuration override
     */
    removeOverride(key) {
        const removed = this.configOverrides.delete(key);
        if (removed && this.config) {
            // Reload config to remove the override
            this.reloadConfig();
            this.emit('configChanged', { key, removed: true });
        }
        return removed;
    }
    /**
     * Get all active overrides
     */
    getOverrides() {
        return Array.from(this.configOverrides.values());
    }
    /**
     * Inject environment variables from configuration
     */
    injectEnvironmentVariables() {
        if (!this.config) {
            throw new Error('Configuration not loaded');
        }
        // Inject table names
        for (const [key, tableName] of Object.entries(this.config.tables)) {
            const envKey = `${key.toUpperCase()}_TABLE`;
            process.env[envKey] = tableName;
        }
        // Inject server configuration
        process.env.PROXY_PORT = this.config.server.proxyPort.toString();
        process.env.SAM_PORT = this.config.server.samPort.toString();
        process.env.API_EXPLORER_PORT = this.config.server.apiExplorerPort.toString();
        process.env.DYNAMODB_PORT = this.config.server.dynamoPort.toString();
        // Inject database configuration
        process.env.DYNAMODB_ENDPOINT = this.config.database.endpoint;
        process.env.AWS_REGION = this.config.database.region;
        process.env.AWS_ACCESS_KEY_ID = this.config.database.accessKeyId;
        process.env.AWS_SECRET_ACCESS_KEY = this.config.database.secretAccessKey;
        // Inject logging configuration
        process.env.LOG_LEVEL = this.config.logging.level;
        process.env.ENABLE_FILE_LOGGING = this.config.logging.enableFileLogging.toString();
        process.env.LOG_DIRECTORY = this.config.logging.logDirectory;
        this.emit('environmentInjected');
    }
    /**
     * Get environment variables as object
     */
    getEnvironmentVariables() {
        if (!this.config) {
            throw new Error('Configuration not loaded');
        }
        const envVars = {};
        // Add table names
        for (const [key, tableName] of Object.entries(this.config.tables)) {
            const envKey = `${key.toUpperCase()}_TABLE`;
            envVars[envKey] = tableName;
        }
        // Add other configuration
        envVars.DYNAMODB_ENDPOINT = this.config.database.endpoint;
        envVars.AWS_REGION = this.config.database.region;
        envVars.LOG_LEVEL = this.config.logging.level;
        envVars.LAMBDA_TIMEOUT = this.config.lambdaTimeout.toString();
        return envVars;
    }
    /**
     * Start watching configuration files for changes
     */
    startWatching() {
        if (this.isWatching) {
            return;
        }
        const configFiles = [
            path.join(this.configDir, 'shared.env'),
            path.join(this.configDir, `${this.environment}.env`)
        ];
        for (const configFile of configFiles) {
            if (fs.existsSync(configFile)) {
                const watcher = fs.watch(configFile, { persistent: false }, (eventType, filename) => {
                    if (eventType === 'change') {
                        console.log(`Configuration file changed: ${filename}`);
                        this.handleConfigFileChange(configFile);
                    }
                });
                this.watchers.push(watcher);
            }
        }
        this.isWatching = true;
        this.emit('watchingStarted');
        console.log(`Started watching ${this.watchers.length} configuration files`);
    }
    /**
     * Stop watching configuration files
     */
    stopWatching() {
        if (!this.isWatching) {
            return;
        }
        for (const watcher of this.watchers) {
            watcher.close();
        }
        this.watchers = [];
        this.isWatching = false;
        this.emit('watchingStopped');
        console.log('Stopped watching configuration files');
    }
    /**
     * Handle configuration file changes
     */
    handleConfigFileChange(configFile) {
        try {
            // Debounce rapid file changes
            setTimeout(() => {
                console.log(`Reloading configuration due to change in: ${path.basename(configFile)}`);
                const oldConfig = { ...this.config };
                this.reloadConfig();
                this.emit('configReloaded', {
                    file: configFile,
                    oldConfig,
                    newConfig: this.config
                });
                console.log('Configuration reloaded successfully');
            }, 500);
        }
        catch (error) {
            console.error(`Error reloading configuration: ${error}`);
            this.emit('configReloadError', { file: configFile, error });
        }
    }
    /**
     * Validate configuration file syntax
     */
    validateConfigFile(filePath) {
        const errors = [];
        const warnings = [];
        if (!fs.existsSync(filePath)) {
            errors.push(`Configuration file does not exist: ${filePath}`);
            return { isValid: false, errors, warnings };
        }
        try {
            const content = fs.readFileSync(filePath, 'utf8');
            const parsed = dotenv.parse(content);
            // Check for common syntax issues
            const lines = content.split('\n');
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                if (line && !line.startsWith('#') && !line.includes('=')) {
                    warnings.push(`Line ${i + 1}: Missing '=' in configuration line: ${line}`);
                }
            }
            // Check for duplicate keys
            const keys = Object.keys(parsed);
            const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
            if (duplicates.length > 0) {
                errors.push(`Duplicate configuration keys: ${duplicates.join(', ')}`);
            }
            // Check for empty values
            for (const [key, value] of Object.entries(parsed)) {
                if (value === '') {
                    warnings.push(`Empty value for configuration key: ${key}`);
                }
            }
        }
        catch (error) {
            errors.push(`Failed to parse configuration file: ${error}`);
        }
        return {
            isValid: errors.length === 0,
            errors,
            warnings
        };
    }
    /**
     * Get configuration file status
     */
    getConfigFileStatus() {
        const configFiles = [
            path.join(this.configDir, 'shared.env'),
            path.join(this.configDir, `${this.environment}.env`)
        ];
        return configFiles.map(file => {
            const exists = fs.existsSync(file);
            let lastModified;
            let size;
            if (exists) {
                const stats = fs.statSync(file);
                lastModified = stats.mtime;
                size = stats.size;
            }
            return {
                file: path.basename(file),
                exists,
                lastModified,
                size
            };
        });
    }
    /**
     * Cleanup resources
     */
    destroy() {
        this.stopWatching();
        this.removeAllListeners();
        this.config = null;
        this.configOverrides.clear();
    }
    /**
     * Build configuration object from environment variables
     */
    buildConfigFromEnv() {
        return {
            name: this.environment,
            dynamodbEndpoint: process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000',
            apiGatewayEndpoint: process.env.API_GATEWAY_ENDPOINT || 'http://localhost:3000',
            lambdaTimeout: parseInt(process.env.LAMBDA_TIMEOUT || '30'),
            logLevel: process.env.LOG_LEVEL || 'info',
            tables: {
                doctors: process.env.DOCTORS_TABLE || 'doctors',
                patients: process.env.PATIENTS_TABLE || 'patients',
                appointments: process.env.APPOINTMENTS_TABLE || 'appointments',
                doctorBasicInfo: process.env.DOCTOR_BASIC_INFO_TABLE || 'therapists',
                doctorProfile: process.env.DOCTOR_PROFILE_TABLE || 'therapist-profile',
                consultationServices: process.env.CONSULTATION_SERVICES_TABLE || 'consultation-services',
                doctorAvailability: process.env.DOCTOR_AVAILABILITY_TABLE || 'therapist-availability'
            },
            server: {
                proxyPort: parseInt(process.env.PROXY_PORT || '3001'),
                samPort: parseInt(process.env.SAM_PORT || '3000'),
                apiExplorerPort: parseInt(process.env.API_EXPLORER_PORT || '8080'),
                dynamoPort: parseInt(process.env.DYNAMODB_PORT || '8000')
            },
            build: {
                watchMode: process.env.WATCH_MODE === 'true',
                hotSwapEnabled: process.env.HOT_SWAP_ENABLED === 'true',
                buildTimeout: parseInt(process.env.BUILD_TIMEOUT || '60'),
                parallelBuilds: process.env.PARALLEL_BUILDS === 'true'
            },
            database: {
                endpoint: process.env.DYNAMODB_ENDPOINT || 'http://localhost:8000',
                region: process.env.AWS_REGION || 'us-east-1',
                accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'local',
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'local'
            },
            logging: {
                level: process.env.LOG_LEVEL || 'info',
                enableFileLogging: process.env.ENABLE_FILE_LOGGING === 'true',
                logDirectory: process.env.LOG_DIRECTORY || './logs'
            },
            testing: {
                autoValidation: process.env.AUTO_VALIDATION === 'true',
                testDataSet: process.env.TEST_DATA_SET || 'basic',
                validationTimeout: parseInt(process.env.VALIDATION_TIMEOUT || '30')
            }
        };
    }
}
exports.ConfigManager = ConfigManager;
// Export singleton instance
exports.configManager = new ConfigManager(process.env.NODE_ENV || 'local');
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29uZmlnLW1hbmFnZXIuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJjb25maWctbWFuYWdlci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSx1Q0FBeUI7QUFDekIsMkNBQTZCO0FBQzdCLCtDQUFpQztBQUNqQyxtQ0FBc0M7QUF5RHRDLE1BQWEsYUFBYyxTQUFRLHFCQUFZO0lBUTdDLFlBQVksY0FBd0MsT0FBTztRQUN6RCxLQUFLLEVBQUUsQ0FBQztRQVBGLFdBQU0sR0FBNkIsSUFBSSxDQUFDO1FBRXhDLG9CQUFlLEdBQWdDLElBQUksR0FBRyxFQUFFLENBQUM7UUFDekQsYUFBUSxHQUFtQixFQUFFLENBQUM7UUFDOUIsZUFBVSxHQUFZLEtBQUssQ0FBQztRQUlsQyxJQUFJLENBQUMsV0FBVyxHQUFHLFdBQVcsQ0FBQztRQUMvQixJQUFJLENBQUMsU0FBUyxHQUFHLElBQUksQ0FBQyxJQUFJLENBQUMsU0FBUyxFQUFFLFFBQVEsQ0FBQyxDQUFDO0lBQ2xELENBQUM7SUFFRDs7T0FFRztJQUNILFVBQVU7UUFDUixJQUFJLElBQUksQ0FBQyxNQUFNLEVBQUUsQ0FBQztZQUNoQixPQUFPLElBQUksQ0FBQyxNQUFNLENBQUM7UUFDckIsQ0FBQztRQUVELE1BQU0sV0FBVyxHQUFHLElBQUksQ0FBQyxtQkFBbUIsRUFBRSxDQUFDO1FBQy9DLElBQUksQ0FBQyxNQUFNLEdBQUcsV0FBVyxDQUFDLE1BQU0sQ0FBQztRQUVqQyw2QkFBNkI7UUFDN0IsSUFBSSxDQUFDLGNBQWMsRUFBRSxDQUFDO1FBRXRCLHlCQUF5QjtRQUN6QixNQUFNLFVBQVUsR0FBRyxJQUFJLENBQUMsY0FBYyxFQUFFLENBQUM7UUFDekMsSUFBSSxDQUFDLFVBQVUsQ0FBQyxPQUFPLEVBQUUsQ0FBQztZQUN4QixNQUFNLElBQUksS0FBSyxDQUFDLG9DQUFvQyxVQUFVLENBQUMsTUFBTSxDQUFDLElBQUksQ0FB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QUFDLEdBQUcsQ0FBQyxhQUFhLElBQUksT0FBTztnQkFDakQsaUJBQWlCLEVBQUUsUUFBUSxDQUFDLE9BQU8sQ0FBQyxHQUFHLENBQUMsa0JBQWtCLElBQUksSUFBSSxDQUFDO2FBQ3BFO1NBQ0YsQ0FBQztJQUNKLENBQUM7Q0FDRjtBQXp3QkQsc0NBeXdCQztBQUVELDRCQUE0QjtBQUNmLFFBQUEsYUFBYSxHQUFHLElBQUksYUFBYSxDQUMzQyxPQUFPLENBQUMsR0FBRyxDQUFDLFFBQXFDLElBQUksT0FBTyxDQUM5RCxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgZnMgZnJvbSAnZnMnO1xuaW1wb3J0ICogYXMgcGF0aCBmcm9tICdwYXRoJztcbmltcG9ydCAqIGFzIGRvdGVudiBmcm9tICdkb3RlbnYnO1xuaW1wb3J0IHsgRXZlbnRFbWl0dGVyIH0gZnJvbSAnZXZlbnRzJztcblxuZXhwb3J0IGludGVyZmFjZSBFbnZpcm9ubWVudENvbmZpZyB7XG4gIG5hbWU6IHN0cmluZztcbiAgZHluYW1vZGJFbmRwb2ludDogc3RyaW5nO1xuICBhcGlHYXRld2F5RW5kcG9pbnQ6IHN0cmluZztcbiAgbGFtYmRhVGltZW91dDogbnVtYmVyO1xuICBsb2dMZXZlbDogc3RyaW5nO1xuICB0YWJsZXM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG4gIHNlcnZlcjoge1xuICAgIHByb3h5UG9ydDogbnVtYmVyO1xuICAgIHNhbVBvcnQ6IG51bWJlcjtcbiAgICBhcGlFeHBsb3JlclBvcnQ6IG51bWJlcjtcbiAgICBkeW5hbW9Qb3J0OiBudW1iZXI7XG4gIH07XG4gIGJ1aWxkOiB7XG4gICAgd2F0Y2hNb2RlOiBib29sZWFuO1xuICAgIGhvdFN3YXBFbmFibGVkOiBib29sZWFuO1xuICAgIGJ1aWxkVGltZW91dDogbnVtYmVyO1xuICAgIHBhcmFsbGVsQnVpbGRzOiBib29sZWFuO1xuICB9O1xuICBkYXRhYmFzZToge1xuICAgIGVuZHBvaW50OiBzdHJpbmc7XG4gICAgcmVnaW9uOiBzdHJpbmc7XG4gICAgYWNjZXNzS2V5SWQ6IHN0cmluZztcbiAgICBzZWNyZXRBY2Nlc3NLZXk6IHN0cmluZztcbiAgfTtcbiAgbG9nZ2luZzoge1xuICAgIGxldmVsOiBzdHJpbmc7XG4gICAgZW5hYmxlRmlsZUxvZ2dpbmc6IGJvb2xlYW47XG4gICAgbG9nRGlyZWN0b3J5OiBzdHJpbmc7XG4gIH07XG4gIHRlc3Rpbmc6IHtcbiAgICBhdXRvVmFsaWRhdGlvbjogYm9vbGVhbjtcbiAgICB0ZXN0RGF0YVNldDogc3RyaW5nO1xuICAgIHZhbGlkYXRpb25UaW1lb3V0OiBudW1iZXI7XG4gIH07XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgVmFsaWRhdGlvblJlc3VsdCB7XG4gIGlzVmFsaWQ6IGJvb2xlYW47XG4gIGVycm9yczogc3RyaW5nW107XG4gIHdhcm5pbmdzOiBzdHJpbmdbXTtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDb25maWdPdmVycmlkZSB7XG4gIGtleTogc3RyaW5nO1xuICB2YWx1ZTogYW55O1xuICBzb3VyY2U6ICdlbnYnIHwgJ2ZpbGUnIHwgJ292ZXJyaWRlJztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBDb25maWdNZXJnZVJlc3VsdCB7XG4gIGNvbmZpZzogRW52aXJvbm1lbnRDb25maWc7XG4gIG92ZXJyaWRlczogQ29uZmlnT3ZlcnJpZGVbXTtcbiAgY29uZmxpY3RzOiBzdHJpbmdbXTtcbn1cblxuZXhwb3J0IGNsYXNzIENvbmZpZ01hbmFnZXIgZXh0ZW5kcyBFdmVudEVtaXR0ZXIge1xuICBwcml2YXRlIGVudmlyb25tZW50OiAnbG9jYWwnIHwgJ2F3cycgfCAndGVzdCc7XG4gIHByaXZhdGUgY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZyB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGNvbmZpZ0Rpcjogc3RyaW5nO1xuICBwcml2YXRlIGNvbmZpZ092ZXJyaWRlczogTWFwPHN0cmluZywgQ29uZmlnT3ZlcnJpZGU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHdhdGNoZXJzOiBmcy5GU1dhdGNoZXJbXSA9IFtdO1xuICBwcml2YXRlIGlzV2F0Y2hpbmc6IGJvb2xlYW4gPSBmYWxzZTtcblxuICBjb25zdHJ1Y3RvcihlbnZpcm9ubWVudDogJ2xvY2FsJyB8ICdhd3MnIHwgJ3Rlc3QnID0gJ2xvY2FsJykge1xuICAgIHN1cGVyKCk7XG4gICAgdGhpcy5lbnZpcm9ubWVudCA9IGVudmlyb25tZW50O1xuICAgIHRoaXMuY29uZmlnRGlyID0gcGF0aC5qb2luKF9fZGlybmFtZSwgJ2NvbmZpZycpO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWQgY29uZmlndXJhdGlvbiBmb3IgdGhlIGN1cnJlbnQgZW52aXJvbm1lbnRcbiAgICovXG4gIGxvYWRDb25maWcoKTogRW52aXJvbm1lbnRDb25maWcge1xuICAgIGlmICh0aGlzLmNvbmZpZykge1xuICAgICAgcmV0dXJuIHRoaXMuY29uZmlnO1xuICAgIH1cblxuICAgIGNvbnN0IG1lcmdlUmVzdWx0ID0gdGhpcy5tZXJnZUNvbmZpZ3VyYXRpb25zKCk7XG4gICAgdGhpcy5jb25maWcgPSBtZXJnZVJlc3VsdC5jb25maWc7XG4gICAgXG4gICAgLy8gQXBwbHkgYW55IG1hbnVhbCBvdmVycmlkZXNcbiAgICB0aGlzLmFwcGx5T3ZlcnJpZGVzKCk7XG4gICAgXG4gICAgLy8gVmFsaWRhdGUgY29uZmlndXJhdGlvblxuICAgIGNvbnN0IHZhbGlkYXRpb24gPSB0aGlzLnZhbGlkYXRlQ29uZmlnKCk7XG4gICAgaWYgKCF2YWxpZGF0aW9uLmlzVmFsaWQpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgQ29uZmlndXJhdGlvbiB2YWxpZGF0aW9uIGZhaWxlZDogJHt2YWxpZGF0aW9uLmVycm9ycy5qb2luKCcsICcpfWApO1xuICAgIH1cblxuICAgIC8vIExvZyBjb25maWd1cmF0aW9uIGxvYWRpbmcgaW5mb1xuICAgIGNvbnNvbGUubG9nKGBDb25maWd1cmF0aW9uIGxvYWRlZCBmb3IgZW52aXJvbm1lbnQ6ICR7dGhpcy5lbnZpcm9ubWVudH1gKTtcbiAgICBpZiAobWVyZ2VSZXN1bHQub3ZlcnJpZGVzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnNvbGUubG9nKGBBcHBsaWVkICR7bWVyZ2VSZXN1bHQub3ZlcnJpZGVzLmxlbmd0aH0gY29uZmlndXJhdGlvbiBvdmVycmlkZXNgKTtcbiAgICB9XG4gICAgaWYgKG1lcmdlUmVzdWx0LmNvbmZsaWN0cy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zb2xlLndhcm4oYENvbmZpZ3VyYXRpb24gY29uZmxpY3RzIGRldGVjdGVkOiAke21lcmdlUmVzdWx0LmNvbmZsaWN0cy5qb2luKCcsICcpfWApO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLmNvbmZpZztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZWxvYWQgY29uZmlndXJhdGlvbiBmcm9tIGZpbGVzXG4gICAqL1xuICByZWxvYWRDb25maWcoKTogRW52aXJvbm1lbnRDb25maWcge1xuICAgIHRoaXMuY29uZmlnID0gbnVsbDtcbiAgICB0aGlzLmNsZWFyRW52aXJvbm1lbnRWYXJpYWJsZXMoKTtcbiAgICByZXR1cm4gdGhpcy5sb2FkQ29uZmlnKCk7XG4gIH1cblxuICAvKipcbiAgICogTWVyZ2UgY29uZmlndXJhdGlvbnMgZnJvbSBtdWx0aXBsZSBzb3VyY2VzXG4gICAqL1xuICBwcml2YXRlIG1lcmdlQ29uZmlndXJhdGlvbnMoKTogQ29uZmlnTWVyZ2VSZXN1bHQge1xuICAgIGNvbnN0IG92ZXJyaWRlczogQ29uZmlnT3ZlcnJpZGVbXSA9IFtdO1xuICAgIGNvbnN0IGNvbmZsaWN0czogc3RyaW5nW10gPSBbXTtcbiAgICBcbiAgICAvLyBTdG9yZSBvcmlnaW5hbCBlbnYgdmFycyB0byBkZXRlY3QgY29uZmxpY3RzXG4gICAgY29uc3Qgb3JpZ2luYWxFbnYgPSB7IC4uLnByb2Nlc3MuZW52IH07XG4gICAgXG4gICAgLy8gTG9hZCBzaGFyZWQgY29uZmlndXJhdGlvbiBmaXJzdFxuICAgIGNvbnN0IHNoYXJlZENvbmZpZ1BhdGggPSBwYXRoLmpvaW4odGhpcy5jb25maWdEaXIsICdzaGFyZWQuZW52Jyk7XG4gICAgaWYgKGZzLmV4aXN0c1N5bmMoc2hhcmVkQ29uZmlnUGF0aCkpIHtcbiAgICAgIGNvbnN0IHNoYXJlZENvbmZpZyA9IGRvdGVudi5wYXJzZShmcy5yZWFkRmlsZVN5bmMoc2hhcmVkQ29uZmlnUGF0aCkpO1xuICAgICAgdGhpcy5sb2FkQ29uZmlnRmlsZShzaGFyZWRDb25maWcsICdzaGFyZWQuZW52Jywgb3ZlcnJpZGVzLCBjb25mbGljdHMsIG9yaWdpbmFsRW52KTtcbiAgICB9XG5cbiAgICAvLyBMb2FkIGVudmlyb25tZW50LXNwZWNpZmljIGNvbmZpZ3VyYXRpb25cbiAgICBjb25zdCBlbnZDb25maWdQYXRoID0gcGF0aC5qb2luKHRoaXMuY29uZmlnRGlyLCBgJHt0aGlzLmVudmlyb25tZW50fS5lbnZgKTtcbiAgICBpZiAoZnMuZXhpc3RzU3luYyhlbnZDb25maWdQYXRoKSkge1xuICAgICAgY29uc3QgZW52Q29uZmlnID0gZG90ZW52LnBhcnNlKGZzLnJlYWRGaWxlU3luYyhlbnZDb25maWdQYXRoKSk7XG4gICAgICB0aGlzLmxvYWRDb25maWdGaWxlKGVudkNvbmZpZywgYCR7dGhpcy5lbnZpcm9ubWVudH0uZW52YCwgb3ZlcnJpZGVzLCBjb25mbGljdHMsIG9yaWdpbmFsRW52KTtcbiAgICB9XG5cbiAgICAvLyBCdWlsZCBjb25maWd1cmF0aW9uIG9iamVjdFxuICAgIGNvbnN0IGNvbmZpZyA9IHRoaXMuYnVpbGRDb25maWdGcm9tRW52KCk7XG4gICAgXG4gICAgcmV0dXJuIHsgY29uZmlnLCBvdmVycmlkZXMsIGNvbmZsaWN0cyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWQgY29uZmlndXJhdGlvbiBmcm9tIGEgZmlsZSBhbmQgdHJhY2sgb3ZlcnJpZGVzXG4gICAqL1xuICBwcml2YXRlIGxvYWRDb25maWdGaWxlKFxuICAgIGNvbmZpZ0RhdGE6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4sXG4gICAgZmlsZW5hbWU6IHN0cmluZyxcbiAgICBvdmVycmlkZXM6IENvbmZpZ092ZXJyaWRlW10sXG4gICAgY29uZmxpY3RzOiBzdHJpbmdbXSxcbiAgICBvcmlnaW5hbEVudjogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgdW5kZWZpbmVkPlxuICApOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IFtrZXksIHZhbHVlXSBvZiBPYmplY3QuZW50cmllcyhjb25maWdEYXRhKSkge1xuICAgICAgY29uc3QgZXhpc3RpbmdWYWx1ZSA9IHByb2Nlc3MuZW52W2tleV07XG4gICAgICBjb25zdCBvcmlnaW5hbFZhbHVlID0gb3JpZ2luYWxFbnZba2V5XTtcbiAgICAgIFxuICAgICAgaWYgKGV4aXN0aW5nVmFsdWUgJiYgZXhpc3RpbmdWYWx1ZSAhPT0gdmFsdWUgJiYgb3JpZ2luYWxWYWx1ZSAhPT0gZXhpc3RpbmdWYWx1ZSkge1xuICAgICAgICBjb25mbGljdHMucHVzaChgJHtrZXl9ICgke2ZpbGVuYW1lfSB2cyBleGlzdGluZylgKTtcbiAgICAgIH1cbiAgICAgIFxuICAgICAgcHJvY2Vzcy5lbnZba2V5XSA9IHZhbHVlO1xuICAgICAgb3ZlcnJpZGVzLnB1c2goe1xuICAgICAgICBrZXksXG4gICAgICAgIHZhbHVlLFxuICAgICAgICBzb3VyY2U6ICdmaWxlJ1xuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEFwcGx5IG1hbnVhbCBjb25maWd1cmF0aW9uIG92ZXJyaWRlc1xuICAgKi9cbiAgcHJpdmF0ZSBhcHBseU92ZXJyaWRlcygpOiB2b2lkIHtcbiAgICBpZiAoIXRoaXMuY29uZmlnKSByZXR1cm47XG4gICAgXG4gICAgZm9yIChjb25zdCBba2V5LCBvdmVycmlkZV0gb2YgdGhpcy5jb25maWdPdmVycmlkZXMpIHtcbiAgICAgIHRoaXMuc2V0TmVzdGVkVmFsdWUodGhpcy5jb25maWcsIGtleSwgb3ZlcnJpZGUudmFsdWUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXQgYSBuZXN0ZWQgdmFsdWUgaW4gdGhlIGNvbmZpZ3VyYXRpb24gb2JqZWN0XG4gICAqL1xuICBwcml2YXRlIHNldE5lc3RlZFZhbHVlKG9iajogYW55LCBwYXRoOiBzdHJpbmcsIHZhbHVlOiBhbnkpOiB2b2lkIHtcbiAgICBjb25zdCBrZXlzID0gcGF0aC5zcGxpdCgnLicpO1xuICAgIGxldCBjdXJyZW50ID0gb2JqO1xuICAgIFxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwga2V5cy5sZW5ndGggLSAxOyBpKyspIHtcbiAgICAgIGNvbnN0IGtleSA9IGtleXNbaV07XG4gICAgICBpZiAoIShrZXkgaW4gY3VycmVudCkpIHtcbiAgICAgICAgY3VycmVudFtrZXldID0ge307XG4gICAgICB9XG4gICAgICBjdXJyZW50ID0gY3VycmVudFtrZXldO1xuICAgIH1cbiAgICBcbiAgICBjdXJyZW50W2tleXNba2V5cy5sZW5ndGggLSAxXV0gPSB2YWx1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhciBlbnZpcm9ubWVudCB2YXJpYWJsZXMgbG9hZGVkIGZyb20gY29uZmlnIGZpbGVzXG4gICAqL1xuICBwcml2YXRlIGNsZWFyRW52aXJvbm1lbnRWYXJpYWJsZXMoKTogdm9pZCB7XG4gICAgLy8gT25seSBjbGVhciB2YXJpYWJsZXMgdGhhdCB3ZXJlIGxvYWRlZCBmcm9tIGNvbmZpZyBmaWxlc1xuICAgIGNvbnN0IGNvbmZpZ0ZpbGVzID0gWydzaGFyZWQuZW52JywgYCR7dGhpcy5lbnZpcm9ubWVudH0uZW52YF07XG4gICAgXG4gICAgZm9yIChjb25zdCBmaWxlbmFtZSBvZiBjb25maWdGaWxlcykge1xuICAgICAgY29uc3QgY29uZmlnUGF0aCA9IHBhdGguam9pbih0aGlzLmNvbmZpZ0RpciwgZmlsZW5hbWUpO1xuICAgICAgaWYgKGZzLmV4aXN0c1N5bmMoY29uZmlnUGF0aCkpIHtcbiAgICAgICAgY29uc3QgY29uZmlnRGF0YSA9IGRvdGVudi5wYXJzZShmcy5yZWFkRmlsZVN5bmMoY29uZmlnUGF0aCkpO1xuICAgICAgICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyhjb25maWdEYXRhKSkge1xuICAgICAgICAgIGRlbGV0ZSBwcm9jZXNzLmVudltrZXldO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIHRoZSBjdXJyZW50IGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHZhbGlkYXRlQ29uZmlnKCk6IFZhbGlkYXRpb25SZXN1bHQge1xuICAgIGNvbnN0IGVycm9yczogc3RyaW5nW10gPSBbXTtcbiAgICBjb25zdCB3YXJuaW5nczogc3RyaW5nW10gPSBbXTtcblxuICAgIGlmICghdGhpcy5jb25maWcpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdDb25maWd1cmF0aW9uIG5vdCBsb2FkZWQnKTtcbiAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcnMsIHdhcm5pbmdzIH07XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgdXNpbmcgc2NoZW1hLWJhc2VkIHZhbGlkYXRpb25cbiAgICB0aGlzLnZhbGlkYXRlQ29uZmlnU2NoZW1hKHRoaXMuY29uZmlnLCBlcnJvcnMsIHdhcm5pbmdzKTtcbiAgICBcbiAgICAvLyBWYWxpZGF0ZSBidXNpbmVzcyBydWxlc1xuICAgIHRoaXMudmFsaWRhdGVCdXNpbmVzc1J1bGVzKHRoaXMuY29uZmlnLCBlcnJvcnMsIHdhcm5pbmdzKTtcbiAgICBcbiAgICAvLyBWYWxpZGF0ZSBlbnZpcm9ubWVudC1zcGVjaWZpYyBydWxlc1xuICAgIHRoaXMudmFsaWRhdGVFbnZpcm9ubWVudFJ1bGVzKHRoaXMuY29uZmlnLCBlcnJvcnMsIHdhcm5pbmdzKTtcblxuICAgIHJldHVybiB7XG4gICAgICBpc1ZhbGlkOiBlcnJvcnMubGVuZ3RoID09PSAwLFxuICAgICAgZXJyb3JzLFxuICAgICAgd2FybmluZ3NcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGNvbmZpZ3VyYXRpb24gYWdhaW5zdCBzY2hlbWFcbiAgICovXG4gIHByaXZhdGUgdmFsaWRhdGVDb25maWdTY2hlbWEoY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZywgZXJyb3JzOiBzdHJpbmdbXSwgd2FybmluZ3M6IHN0cmluZ1tdKTogdm9pZCB7XG4gICAgLy8gVmFsaWRhdGUgcmVxdWlyZWQgZmllbGRzXG4gICAgY29uc3QgcmVxdWlyZWRGaWVsZHMgPSBbXG4gICAgICAnbmFtZScsXG4gICAgICAnZHluYW1vZGJFbmRwb2ludCcsXG4gICAgICAnbGFtYmRhVGltZW91dCcsXG4gICAgICAnbG9nTGV2ZWwnXG4gICAgXTtcblxuICAgIGZvciAoY29uc3QgZmllbGQgb2YgcmVxdWlyZWRGaWVsZHMpIHtcbiAgICAgIGlmICghY29uZmlnW2ZpZWxkIGFzIGtleW9mIEVudmlyb25tZW50Q29uZmlnXSkge1xuICAgICAgICBlcnJvcnMucHVzaChgTWlzc2luZyByZXF1aXJlZCBmaWVsZDogJHtmaWVsZH1gKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBuZXN0ZWQgcmVxdWlyZWQgZmllbGRzXG4gICAgY29uc3QgbmVzdGVkUmVxdWlyZWRGaWVsZHMgPSBbXG4gICAgICB7IHBhdGg6ICdzZXJ2ZXIucHJveHlQb3J0JywgdHlwZTogJ251bWJlcicgfSxcbiAgICAgIHsgcGF0aDogJ3NlcnZlci5zYW1Qb3J0JywgdHlwZTogJ251bWJlcicgfSxcbiAgICAgIHsgcGF0aDogJ3NlcnZlci5hcGlFeHBsb3JlclBvcnQnLCB0eXBlOiAnbnVtYmVyJyB9LFxuICAgICAgeyBwYXRoOiAnc2VydmVyLmR5bmFtb1BvcnQnLCB0eXBlOiAnbnVtYmVyJyB9LFxuICAgICAgeyBwYXRoOiAnZGF0YWJhc2UuZW5kcG9pbnQnLCB0eXBlOiAnc3RyaW5nJyB9LFxuICAgICAgeyBwYXRoOiAnZGF0YWJhc2UucmVnaW9uJywgdHlwZTogJ3N0cmluZycgfSxcbiAgICAgIHsgcGF0aDogJ2xvZ2dpbmcubGV2ZWwnLCB0eXBlOiAnc3RyaW5nJyB9LFxuICAgICAgeyBwYXRoOiAnbG9nZ2luZy5sb2dEaXJlY3RvcnknLCB0eXBlOiAnc3RyaW5nJyB9XG4gICAgXTtcblxuICAgIGZvciAoY29uc3QgZmllbGQgb2YgbmVzdGVkUmVxdWlyZWRGaWVsZHMpIHtcbiAgICAgIGNvbnN0IHZhbHVlID0gdGhpcy5nZXQoZmllbGQucGF0aCk7XG4gICAgICBpZiAodmFsdWUgPT09IHVuZGVmaW5lZCB8fCB2YWx1ZSA9PT0gbnVsbCkge1xuICAgICAgICBlcnJvcnMucHVzaChgTWlzc2luZyByZXF1aXJlZCBmaWVsZDogJHtmaWVsZC5wYXRofWApO1xuICAgICAgfSBlbHNlIGlmICh0eXBlb2YgdmFsdWUgIT09IGZpZWxkLnR5cGUpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgdHlwZSBmb3IgJHtmaWVsZC5wYXRofTogZXhwZWN0ZWQgJHtmaWVsZC50eXBlfSwgZ290ICR7dHlwZW9mIHZhbHVlfWApO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIHRhYmxlIG5hbWVzXG4gICAgY29uc3QgdGFibGVOYW1lcyA9IE9iamVjdC52YWx1ZXMoY29uZmlnLnRhYmxlcyk7XG4gICAgaWYgKHRhYmxlTmFtZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICBlcnJvcnMucHVzaCgnTm8gdGFibGUgbmFtZXMgY29uZmlndXJlZCcpO1xuICAgIH1cblxuICAgIGZvciAoY29uc3QgW2tleSwgdGFibGVOYW1lXSBvZiBPYmplY3QuZW50cmllcyhjb25maWcudGFibGVzKSkge1xuICAgICAgaWYgKCF0YWJsZU5hbWUgfHwgdHlwZW9mIHRhYmxlTmFtZSAhPT0gJ3N0cmluZycpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgdGFibGUgbmFtZSBmb3IgJHtrZXl9OiAke3RhYmxlTmFtZX1gKTtcbiAgICAgIH0gZWxzZSBpZiAoIS9eW2EtekEtWjAtOV8tXSskLy50ZXN0KHRhYmxlTmFtZSkpIHtcbiAgICAgICAgd2FybmluZ3MucHVzaChgVGFibGUgbmFtZSAke3RhYmxlTmFtZX0gY29udGFpbnMgc3BlY2lhbCBjaGFyYWN0ZXJzYCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGJ1c2luZXNzIHJ1bGVzXG4gICAqL1xuICBwcml2YXRlIHZhbGlkYXRlQnVzaW5lc3NSdWxlcyhjb25maWc6IEVudmlyb25tZW50Q29uZmlnLCBlcnJvcnM6IHN0cmluZ1tdLCB3YXJuaW5nczogc3RyaW5nW10pOiB2b2lkIHtcbiAgICAvLyBWYWxpZGF0ZSBzZXJ2ZXIgcG9ydHNcbiAgICBjb25zdCBwb3J0cyA9IFtcbiAgICAgIGNvbmZpZy5zZXJ2ZXIucHJveHlQb3J0LFxuICAgICAgY29uZmlnLnNlcnZlci5zYW1Qb3J0LFxuICAgICAgY29uZmlnLnNlcnZlci5hcGlFeHBsb3JlclBvcnQsXG4gICAgICBjb25maWcuc2VydmVyLmR5bmFtb1BvcnRcbiAgICBdO1xuXG4gICAgY29uc3QgdW5pcXVlUG9ydHMgPSBuZXcgU2V0KHBvcnRzKTtcbiAgICBpZiAodW5pcXVlUG9ydHMuc2l6ZSAhPT0gcG9ydHMubGVuZ3RoKSB7XG4gICAgICBlcnJvcnMucHVzaCgnU2VydmVyIHBvcnRzIG11c3QgYmUgdW5pcXVlJyk7XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgcG9ydCByYW5nZXNcbiAgICBmb3IgKGNvbnN0IHBvcnQgb2YgcG9ydHMpIHtcbiAgICAgIGlmIChwb3J0IDwgMSB8fCBwb3J0ID4gNjU1MzUpIHtcbiAgICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgcG9ydCBudW1iZXI6ICR7cG9ydH1gKTtcbiAgICAgIH0gZWxzZSBpZiAocG9ydCA8IDEwMjQpIHtcbiAgICAgICAgd2FybmluZ3MucHVzaChgUG9ydCAke3BvcnR9IHJlcXVpcmVzIGVsZXZhdGVkIHByaXZpbGVnZXNgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBsb2cgbGV2ZWxcbiAgICBjb25zdCB2YWxpZExvZ0xldmVscyA9IFsnZGVidWcnLCAnaW5mbycsICd3YXJuJywgJ2Vycm9yJ107XG4gICAgaWYgKCF2YWxpZExvZ0xldmVscy5pbmNsdWRlcyhjb25maWcubG9nZ2luZy5sZXZlbCkpIHtcbiAgICAgIGVycm9ycy5wdXNoKGBJbnZhbGlkIGxvZyBsZXZlbDogJHtjb25maWcubG9nZ2luZy5sZXZlbH0uIFZhbGlkIHZhbHVlczogJHt2YWxpZExvZ0xldmVscy5qb2luKCcsICcpfWApO1xuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIHRpbWVvdXRzXG4gICAgaWYgKGNvbmZpZy5sYW1iZGFUaW1lb3V0IDwgMSB8fCBjb25maWcubGFtYmRhVGltZW91dCA+IDkwMCkge1xuICAgICAgZXJyb3JzLnB1c2goYExhbWJkYSB0aW1lb3V0IG11c3QgYmUgYmV0d2VlbiAxIGFuZCA5MDAgc2Vjb25kcywgZ290OiAke2NvbmZpZy5sYW1iZGFUaW1lb3V0fWApO1xuICAgIH1cblxuICAgIGlmIChjb25maWcuYnVpbGQuYnVpbGRUaW1lb3V0IDwgMTApIHtcbiAgICAgIHdhcm5pbmdzLnB1c2goYEJ1aWxkIHRpbWVvdXQgJHtjb25maWcuYnVpbGQuYnVpbGRUaW1lb3V0fXMgbWF5IGJlIHRvbyBzaG9ydGApO1xuICAgIH1cblxuICAgIGlmIChjb25maWcudGVzdGluZy52YWxpZGF0aW9uVGltZW91dCA8IDUpIHtcbiAgICAgIHdhcm5pbmdzLnB1c2goYFZhbGlkYXRpb24gdGltZW91dCAke2NvbmZpZy50ZXN0aW5nLnZhbGlkYXRpb25UaW1lb3V0fXMgbWF5IGJlIHRvbyBzaG9ydGApO1xuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIGVuZHBvaW50c1xuICAgIGlmIChjb25maWcuZHluYW1vZGJFbmRwb2ludCAmJiAhdGhpcy5pc1ZhbGlkVXJsKGNvbmZpZy5keW5hbW9kYkVuZHBvaW50KSkge1xuICAgICAgZXJyb3JzLnB1c2goYEludmFsaWQgRHluYW1vREIgZW5kcG9pbnQgVVJMOiAke2NvbmZpZy5keW5hbW9kYkVuZHBvaW50fWApO1xuICAgIH1cblxuICAgIGlmIChjb25maWcuYXBpR2F0ZXdheUVuZHBvaW50ICYmICF0aGlzLmlzVmFsaWRVcmwoY29uZmlnLmFwaUdhdGV3YXlFbmRwb2ludCkpIHtcbiAgICAgIGVycm9ycy5wdXNoKGBJbnZhbGlkIEFQSSBHYXRld2F5IGVuZHBvaW50IFVSTDogJHtjb25maWcuYXBpR2F0ZXdheUVuZHBvaW50fWApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZSBlbnZpcm9ubWVudC1zcGVjaWZpYyBydWxlc1xuICAgKi9cbiAgcHJpdmF0ZSB2YWxpZGF0ZUVudmlyb25tZW50UnVsZXMoY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZywgZXJyb3JzOiBzdHJpbmdbXSwgd2FybmluZ3M6IHN0cmluZ1tdKTogdm9pZCB7XG4gICAgc3dpdGNoICh0aGlzLmVudmlyb25tZW50KSB7XG4gICAgICBjYXNlICdsb2NhbCc6XG4gICAgICAgIHRoaXMudmFsaWRhdGVMb2NhbEVudmlyb25tZW50KGNvbmZpZywgZXJyb3JzLCB3YXJuaW5ncyk7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAndGVzdCc6XG4gICAgICAgIHRoaXMudmFsaWRhdGVUZXN0RW52aXJvbm1lbnQoY29uZmlnLCBlcnJvcnMsIHdhcm5pbmdzKTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdhd3MnOlxuICAgICAgICB0aGlzLnZhbGlkYXRlQXdzRW52aXJvbm1lbnQoY29uZmlnLCBlcnJvcnMsIHdhcm5pbmdzKTtcbiAgICAgICAgYnJlYWs7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGxvY2FsIGVudmlyb25tZW50IHNwZWNpZmljIHJ1bGVzXG4gICAqL1xuICBwcml2YXRlIHZhbGlkYXRlTG9jYWxFbnZpcm9ubWVudChjb25maWc6IEVudmlyb25tZW50Q29uZmlnLCBlcnJvcnM6IHN0cmluZ1tdLCB3YXJuaW5nczogc3RyaW5nW10pOiB2b2lkIHtcbiAgICBpZiAoIWNvbmZpZy5idWlsZC5ob3RTd2FwRW5hYmxlZCkge1xuICAgICAgd2FybmluZ3MucHVzaCgnSG90IHN3YXAgaXMgZGlzYWJsZWQgaW4gbG9jYWwgZW52aXJvbm1lbnQnKTtcbiAgICB9XG5cbiAgICBpZiAoIWNvbmZpZy5idWlsZC53YXRjaE1vZGUpIHtcbiAgICAgIHdhcm5pbmdzLnB1c2goJ1dhdGNoIG1vZGUgaXMgZGlzYWJsZWQgaW4gbG9jYWwgZW52aXJvbm1lbnQnKTtcbiAgICB9XG5cbiAgICBpZiAoY29uZmlnLmxvZ2dpbmcubGV2ZWwgPT09ICdlcnJvcicpIHtcbiAgICAgIHdhcm5pbmdzLnB1c2goJ0xvZyBsZXZlbCBpcyBzZXQgdG8gZXJyb3IgaW4gbG9jYWwgZW52aXJvbm1lbnQgLSBjb25zaWRlciB1c2luZyBkZWJ1ZyBvciBpbmZvJyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIHRlc3QgZW52aXJvbm1lbnQgc3BlY2lmaWMgcnVsZXNcbiAgICovXG4gIHByaXZhdGUgdmFsaWRhdGVUZXN0RW52aXJvbm1lbnQoY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZywgZXJyb3JzOiBzdHJpbmdbXSwgd2FybmluZ3M6IHN0cmluZ1tdKTogdm9pZCB7XG4gICAgaWYgKGNvbmZpZy5idWlsZC5ob3RTd2FwRW5hYmxlZCkge1xuICAgICAgd2FybmluZ3MucHVzaCgnSG90IHN3YXAgc2hvdWxkIGJlIGRpc2FibGVkIGluIHRlc3QgZW52aXJvbm1lbnQnKTtcbiAgICB9XG5cbiAgICBpZiAoY29uZmlnLmxvZ2dpbmcuZW5hYmxlRmlsZUxvZ2dpbmcgJiYgY29uZmlnLmxvZ2dpbmcubG9nRGlyZWN0b3J5ID09PSAnLi9sb2dzJykge1xuICAgICAgd2FybmluZ3MucHVzaCgnVGVzdCBlbnZpcm9ubWVudCBzaG91bGQgdXNlIHNlcGFyYXRlIGxvZyBkaXJlY3RvcnknKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGUgQVdTIGVudmlyb25tZW50IHNwZWNpZmljIHJ1bGVzXG4gICAqL1xuICBwcml2YXRlIHZhbGlkYXRlQXdzRW52aXJvbm1lbnQoY29uZmlnOiBFbnZpcm9ubWVudENvbmZpZywgZXJyb3JzOiBzdHJpbmdbXSwgd2FybmluZ3M6IHN0cmluZ1tdKTogdm9pZCB7XG4gICAgaWYgKGNvbmZpZy5idWlsZC5ob3RTd2FwRW5hYmxlZCkge1xuICAgICAgZXJyb3JzLnB1c2goJ0hvdCBzd2FwIG11c3QgYmUgZGlzYWJsZWQgaW4gQVdTIGVudmlyb25tZW50Jyk7XG4gICAgfVxuXG4gICAgaWYgKGNvbmZpZy5idWlsZC53YXRjaE1vZGUpIHtcbiAgICAgIGVycm9ycy5wdXNoKCdXYXRjaCBtb2RlIG11c3QgYmUgZGlzYWJsZWQgaW4gQVdTIGVudmlyb25tZW50Jyk7XG4gICAgfVxuXG4gICAgaWYgKGNvbmZpZy5sb2dnaW5nLmxldmVsID09PSAnZGVidWcnKSB7XG4gICAgICB3YXJuaW5ncy5wdXNoKCdEZWJ1ZyBsb2dnaW5nIGluIEFXUyBlbnZpcm9ubWVudCBtYXkgaW1wYWN0IHBlcmZvcm1hbmNlJyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIGEgc3RyaW5nIGlzIGEgdmFsaWQgVVJMXG4gICAqL1xuICBwcml2YXRlIGlzVmFsaWRVcmwodXJsOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICB0cnkge1xuICAgICAgbmV3IFVSTCh1cmwpO1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfSBjYXRjaCB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIERldGVjdCBtaXNzaW5nIGNvbmZpZ3VyYXRpb24gYW5kIHByb3ZpZGUgc3VnZ2VzdGlvbnNcbiAgICovXG4gIGRldGVjdE1pc3NpbmdDb25maWd1cmF0aW9uKCk6IHN0cmluZ1tdIHtcbiAgICBjb25zdCBzdWdnZXN0aW9uczogc3RyaW5nW10gPSBbXTtcbiAgICBcbiAgICBpZiAoIXRoaXMuY29uZmlnKSB7XG4gICAgICBzdWdnZXN0aW9ucy5wdXNoKCdDb25maWd1cmF0aW9uIG5vdCBsb2FkZWQgLSBjYWxsIGxvYWRDb25maWcoKSBmaXJzdCcpO1xuICAgICAgcmV0dXJuIHN1Z2dlc3Rpb25zO1xuICAgIH1cblxuICAgIC8vIENoZWNrIGZvciBjb21tb24gbWlzc2luZyBjb25maWd1cmF0aW9uc1xuICAgIGNvbnN0IGNvbW1vbkNvbmZpZ3MgPSBbXG4gICAgICB7IGtleTogJ2RhdGFiYXNlLmFjY2Vzc0tleUlkJywgbWVzc2FnZTogJ0FXUyBjcmVkZW50aWFscyBub3QgY29uZmlndXJlZCcgfSxcbiAgICAgIHsga2V5OiAnZGF0YWJhc2Uuc2VjcmV0QWNjZXNzS2V5JywgbWVzc2FnZTogJ0FXUyBzZWNyZXQga2V5IG5vdCBjb25maWd1cmVkJyB9LFxuICAgICAgeyBrZXk6ICdsb2dnaW5nLmxvZ0RpcmVjdG9yeScsIG1lc3NhZ2U6ICdMb2cgZGlyZWN0b3J5IG5vdCBzcGVjaWZpZWQnIH1cbiAgICBdO1xuXG4gICAgZm9yIChjb25zdCBjb25maWcgb2YgY29tbW9uQ29uZmlncykge1xuICAgICAgY29uc3QgdmFsdWUgPSB0aGlzLmdldChjb25maWcua2V5KTtcbiAgICAgIGlmICghdmFsdWUgfHwgdmFsdWUgPT09ICdsb2NhbCcgfHwgdmFsdWUgPT09ICd0ZXN0Jykge1xuICAgICAgICBzdWdnZXN0aW9ucy5wdXNoKGNvbmZpZy5tZXNzYWdlKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBFbnZpcm9ubWVudC1zcGVjaWZpYyBzdWdnZXN0aW9uc1xuICAgIGlmICh0aGlzLmVudmlyb25tZW50ID09PSAnbG9jYWwnKSB7XG4gICAgICBpZiAoIXRoaXMuZ2V0KCdidWlsZC53YXRjaE1vZGUnKSkge1xuICAgICAgICBzdWdnZXN0aW9ucy5wdXNoKCdDb25zaWRlciBlbmFibGluZyB3YXRjaCBtb2RlIGZvciBsb2NhbCBkZXZlbG9wbWVudCcpO1xuICAgICAgfVxuICAgICAgaWYgKCF0aGlzLmdldCgndGVzdGluZy5hdXRvVmFsaWRhdGlvbicpKSB7XG4gICAgICAgIHN1Z2dlc3Rpb25zLnB1c2goJ0NvbnNpZGVyIGVuYWJsaW5nIGF1dG8gdmFsaWRhdGlvbiBmb3IgbG9jYWwgZGV2ZWxvcG1lbnQnKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gc3VnZ2VzdGlvbnM7XG4gIH1cblxuICAvKipcbiAgICogR2V0IHRhYmxlIG5hbWVzIG1hcHBpbmdcbiAgICovXG4gIGdldFRhYmxlTmFtZXMoKTogUmVjb3JkPHN0cmluZywgc3RyaW5nPiB7XG4gICAgaWYgKCF0aGlzLmNvbmZpZykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdDb25maWd1cmF0aW9uIG5vdCBsb2FkZWQnKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuY29uZmlnLnRhYmxlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgZGF0YWJhc2UgY29uZmlndXJhdGlvblxuICAgKi9cbiAgZ2V0RGF0YWJhc2VDb25maWcoKSB7XG4gICAgaWYgKCF0aGlzLmNvbmZpZykge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdDb25maWd1cmF0aW9uIG5vdCBsb2FkZWQnKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuY29uZmlnLmRhdGFiYXNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBjdXJyZW50IGVudmlyb25tZW50IG5hbWVcbiAgICovXG4gIGdldEVudmlyb25tZW50KCk6IHN0cmluZyB7XG4gICAgcmV0dXJuIHRoaXMuZW52aXJvbm1lbnQ7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2sgaWYgcnVubmluZyBpbiBsb2NhbCBkZXZlbG9wbWVudCBtb2RlXG4gICAqL1xuICBpc0xvY2FsKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLmVudmlyb25tZW50ID09PSAnbG9jYWwnO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIHJ1bm5pbmcgaW4gdGVzdCBtb2RlXG4gICAqL1xuICBpc1Rlc3QoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuZW52aXJvbm1lbnQgPT09ICd0ZXN0JztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY29uZmlndXJhdGlvbiB2YWx1ZSBieSBrZXkgd2l0aCBvcHRpb25hbCBkZWZhdWx0XG4gICAqL1xuICBnZXQ8VD4oa2V5OiBzdHJpbmcsIGRlZmF1bHRWYWx1ZT86IFQpOiBUIHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoIXRoaXMuY29uZmlnKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0NvbmZpZ3VyYXRpb24gbm90IGxvYWRlZCcpO1xuICAgIH1cblxuICAgIGNvbnN0IGtleXMgPSBrZXkuc3BsaXQoJy4nKTtcbiAgICBsZXQgdmFsdWU6IGFueSA9IHRoaXMuY29uZmlnO1xuXG4gICAgZm9yIChjb25zdCBrIG9mIGtleXMpIHtcbiAgICAgIHZhbHVlID0gdmFsdWU/LltrXTtcbiAgICAgIGlmICh2YWx1ZSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB2YWx1ZSAhPT0gdW5kZWZpbmVkID8gdmFsdWUgOiBkZWZhdWx0VmFsdWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0IGNvbmZpZ3VyYXRpb24gb3ZlcnJpZGVcbiAgICovXG4gIHNldE92ZXJyaWRlKGtleTogc3RyaW5nLCB2YWx1ZTogYW55LCBzb3VyY2U6ICdlbnYnIHwgJ292ZXJyaWRlJyA9ICdvdmVycmlkZScpOiB2b2lkIHtcbiAgICB0aGlzLmNvbmZpZ092ZXJyaWRlcy5zZXQoa2V5LCB7IGtleSwgdmFsdWUsIHNvdXJjZSB9KTtcbiAgICBcbiAgICAvLyBBcHBseSBpbW1lZGlhdGVseSBpZiBjb25maWcgaXMgbG9hZGVkXG4gICAgaWYgKHRoaXMuY29uZmlnKSB7XG4gICAgICB0aGlzLnNldE5lc3RlZFZhbHVlKHRoaXMuY29uZmlnLCBrZXksIHZhbHVlKTtcbiAgICAgIHRoaXMuZW1pdCgnY29uZmlnQ2hhbmdlZCcsIHsga2V5LCB2YWx1ZSwgc291cmNlIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZW1vdmUgY29uZmlndXJhdGlvbiBvdmVycmlkZVxuICAgKi9cbiAgcmVtb3ZlT3ZlcnJpZGUoa2V5OiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICBjb25zdCByZW1vdmVkID0gdGhpcy5jb25maWdPdmVycmlkZXMuZGVsZXRlKGtleSk7XG4gICAgaWYgKHJlbW92ZWQgJiYgdGhpcy5jb25maWcpIHtcbiAgICAgIC8vIFJlbG9hZCBjb25maWcgdG8gcmVtb3ZlIHRoZSBvdmVycmlkZVxuICAgICAgdGhpcy5yZWxvYWRDb25maWcoKTtcbiAgICAgIHRoaXMuZW1pdCgnY29uZmlnQ2hhbmdlZCcsIHsga2V5LCByZW1vdmVkOiB0cnVlIH0pO1xuICAgIH1cbiAgICByZXR1cm4gcmVtb3ZlZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgYWxsIGFjdGl2ZSBvdmVycmlkZXNcbiAgICovXG4gIGdldE92ZXJyaWRlcygpOiBDb25maWdPdmVycmlkZVtdIHtcbiAgICByZXR1cm4gQXJyYXkuZnJvbSh0aGlzLmNvbmZpZ092ZXJyaWRlcy52YWx1ZXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogSW5qZWN0IGVudmlyb25tZW50IHZhcmlhYmxlcyBmcm9tIGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIGluamVjdEVudmlyb25tZW50VmFyaWFibGVzKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5jb25maWcpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignQ29uZmlndXJhdGlvbiBub3QgbG9hZGVkJyk7XG4gICAgfVxuXG4gICAgLy8gSW5qZWN0IHRhYmxlIG5hbWVzXG4gICAgZm9yIChjb25zdCBba2V5LCB0YWJsZU5hbWVdIG9mIE9iamVjdC5lbnRyaWVzKHRoaXMuY29uZmlnLnRhYmxlcykpIHtcbiAgICAgIGNvbnN0IGVudktleSA9IGAke2tleS50b1VwcGVyQ2FzZSgpfV9UQUJMRWA7XG4gICAgICBwcm9jZXNzLmVudltlbnZLZXldID0gdGFibGVOYW1lO1xuICAgIH1cblxuICAgIC8vIEluamVjdCBzZXJ2ZXIgY29uZmlndXJhdGlvblxuICAgIHByb2Nlc3MuZW52LlBST1hZX1BPUlQgPSB0aGlzLmNvbmZpZy5zZXJ2ZXIucHJveHlQb3J0LnRvU3RyaW5nKCk7XG4gICAgcHJvY2Vzcy5lbnYuU0FNX1BPUlQgPSB0aGlzLmNvbmZpZy5zZXJ2ZXIuc2FtUG9ydC50b1N0cmluZygpO1xuICAgIHByb2Nlc3MuZW52LkFQSV9FWFBMT1JFUl9QT1JUID0gdGhpcy5jb25maWcuc2VydmVyLmFwaUV4cGxvcmVyUG9ydC50b1N0cmluZygpO1xuICAgIHByb2Nlc3MuZW52LkRZTkFNT0RCX1BPUlQgPSB0aGlzLmNvbmZpZy5zZXJ2ZXIuZHluYW1vUG9ydC50b1N0cmluZygpO1xuXG4gICAgLy8gSW5qZWN0IGRhdGFiYXNlIGNvbmZpZ3VyYXRpb25cbiAgICBwcm9jZXNzLmVudi5EWU5BTU9EQl9FTkRQT0lOVCA9IHRoaXMuY29uZmlnLmRhdGFiYXNlLmVuZHBvaW50O1xuICAgIHByb2Nlc3MuZW52LkFXU19SRUdJT04gPSB0aGlzLmNvbmZpZy5kYXRhYmFzZS5yZWdpb247XG4gICAgcHJvY2Vzcy5lbnYuQVdTX0FDQ0VTU19LRVlfSUQgPSB0aGlzLmNvbmZpZy5kYXRhYmFzZS5hY2Nlc3NLZXlJZDtcbiAgICBwcm9jZXNzLmVudi5BV1NfU0VDUkVUX0FDQ0VTU19LRVkgPSB0aGlzLmNvbmZpZy5kYXRhYmFzZS5zZWNyZXRBY2Nlc3NLZXk7XG5cbiAgICAvLyBJbmplY3QgbG9nZ2luZyBjb25maWd1cmF0aW9uXG4gICAgcHJvY2Vzcy5lbnYuTE9HX0xFVkVMID0gdGhpcy5jb25maWcubG9nZ2luZy5sZXZlbDtcbiAgICBwcm9jZXNzLmVudi5FTkFCTEVfRklMRV9MT0dHSU5HID0gdGhpcy5jb25maWcubG9nZ2luZy5lbmFibGVGaWxlTG9nZ2luZy50b1N0cmluZygpO1xuICAgIHByb2Nlc3MuZW52LkxPR19ESVJFQ1RPUlkgPSB0aGlzLmNvbmZpZy5sb2dnaW5nLmxvZ0RpcmVjdG9yeTtcblxuICAgIHRoaXMuZW1pdCgnZW52aXJvbm1lbnRJbmplY3RlZCcpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldCBlbnZpcm9ubWVudCB2YXJpYWJsZXMgYXMgb2JqZWN0XG4gICAqL1xuICBnZXRFbnZpcm9ubWVudFZhcmlhYmxlcygpOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+IHtcbiAgICBpZiAoIXRoaXMuY29uZmlnKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0NvbmZpZ3VyYXRpb24gbm90IGxvYWRlZCcpO1xuICAgIH1cblxuICAgIGNvbnN0IGVudlZhcnM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7fTtcblxuICAgIC8vIEFkZCB0YWJsZSBuYW1lc1xuICAgIGZvciAoY29uc3QgW2tleSwgdGFibGVOYW1lXSBvZiBPYmplY3QuZW50cmllcyh0aGlzLmNvbmZpZy50YWJsZXMpKSB7XG4gICAgICBjb25zdCBlbnZLZXkgPSBgJHtrZXkudG9VcHBlckNhc2UoKX1fVEFCTEVgO1xuICAgICAgZW52VmFyc1tlbnZLZXldID0gdGFibGVOYW1lO1xuICAgIH1cblxuICAgIC8vIEFkZCBvdGhlciBjb25maWd1cmF0aW9uXG4gICAgZW52VmFycy5EWU5BTU9EQl9FTkRQT0lOVCA9IHRoaXMuY29uZmlnLmRhdGFiYXNlLmVuZHBvaW50O1xuICAgIGVudlZhcnMuQVdTX1JFR0lPTiA9IHRoaXMuY29uZmlnLmRhdGFiYXNlLnJlZ2lvbjtcbiAgICBlbnZWYXJzLkxPR19MRVZFTCA9IHRoaXMuY29uZmlnLmxvZ2dpbmcubGV2ZWw7XG4gICAgZW52VmFycy5MQU1CREFfVElNRU9VVCA9IHRoaXMuY29uZmlnLmxhbWJkYVRpbWVvdXQudG9TdHJpbmcoKTtcblxuICAgIHJldHVybiBlbnZWYXJzO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0YXJ0IHdhdGNoaW5nIGNvbmZpZ3VyYXRpb24gZmlsZXMgZm9yIGNoYW5nZXNcbiAgICovXG4gIHN0YXJ0V2F0Y2hpbmcoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuaXNXYXRjaGluZykge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGNvbmZpZ0ZpbGVzID0gW1xuICAgICAgcGF0aC5qb2luKHRoaXMuY29uZmlnRGlyLCAnc2hhcmVkLmVudicpLFxuICAgICAgcGF0aC5qb2luKHRoaXMuY29uZmlnRGlyLCBgJHt0aGlzLmVudmlyb25tZW50fS5lbnZgKVxuICAgIF07XG5cbiAgICBmb3IgKGNvbnN0IGNvbmZpZ0ZpbGUgb2YgY29uZmlnRmlsZXMpIHtcbiAgICAgIGlmIChmcy5leGlzdHNTeW5jKGNvbmZpZ0ZpbGUpKSB7XG4gICAgICAgIGNvbnN0IHdhdGNoZXIgPSBmcy53YXRjaChjb25maWdGaWxlLCB7IHBlcnNpc3RlbnQ6IGZhbHNlIH0sIChldmVudFR5cGUsIGZpbGVuYW1lKSA9PiB7XG4gICAgICAgICAgaWYgKGV2ZW50VHlwZSA9PT0gJ2NoYW5nZScpIHtcbiAgICAgICAgICAgIGNvbnNvbGUubG9nKGBDb25maWd1cmF0aW9uIGZpbGUgY2hhbmdlZDogJHtmaWxlbmFtZX1gKTtcbiAgICAgICAgICAgIHRoaXMuaGFuZGxlQ29uZmlnRmlsZUNoYW5nZShjb25maWdGaWxlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIHRoaXMud2F0Y2hlcnMucHVzaCh3YXRjaGVyKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLmlzV2F0Y2hpbmcgPSB0cnVlO1xuICAgIHRoaXMuZW1pdCgnd2F0Y2hpbmdTdGFydGVkJyk7XG4gICAgY29uc29sZS5sb2coYFN0YXJ0ZWQgd2F0Y2hpbmcgJHt0aGlzLndhdGNoZXJzLmxlbmd0aH0gY29uZmlndXJhdGlvbiBmaWxlc2ApO1xuICB9XG5cbiAgLyoqXG4gICAqIFN0b3Agd2F0Y2hpbmcgY29uZmlndXJhdGlvbiBmaWxlc1xuICAgKi9cbiAgc3RvcFdhdGNoaW5nKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5pc1dhdGNoaW5nKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCB3YXRjaGVyIG9mIHRoaXMud2F0Y2hlcnMpIHtcbiAgICAgIHdhdGNoZXIuY2xvc2UoKTtcbiAgICB9XG5cbiAgICB0aGlzLndhdGNoZXJzID0gW107XG4gICAgdGhpcy5pc1dhdGNoaW5nID0gZmFsc2U7XG4gICAgdGhpcy5lbWl0KCd3YXRjaGluZ1N0b3BwZWQnKTtcbiAgICBjb25zb2xlLmxvZygnU3RvcHBlZCB3YXRjaGluZyBjb25maWd1cmF0aW9uIGZpbGVzJyk7XG4gIH1cblxuICAvKipcbiAgICogSGFuZGxlIGNvbmZpZ3VyYXRpb24gZmlsZSBjaGFuZ2VzXG4gICAqL1xuICBwcml2YXRlIGhhbmRsZUNvbmZpZ0ZpbGVDaGFuZ2UoY29uZmlnRmlsZTogc3RyaW5nKTogdm9pZCB7XG4gICAgdHJ5IHtcbiAgICAgIC8vIERlYm91bmNlIHJhcGlkIGZpbGUgY2hhbmdlc1xuICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgIGNvbnNvbGUubG9nKGBSZWxvYWRpbmcgY29uZmlndXJhdGlvbiBkdWUgdG8gY2hhbmdlIGluOiAke3BhdGguYmFzZW5hbWUoY29uZmlnRmlsZSl9YCk7XG4gICAgICAgIFxuICAgICAgICBjb25zdCBvbGRDb25maWcgPSB7IC4uLnRoaXMuY29uZmlnIH07XG4gICAgICAgIHRoaXMucmVsb2FkQ29uZmlnKCk7XG4gICAgICAgIFxuICAgICAgICB0aGlzLmVtaXQoJ2NvbmZpZ1JlbG9hZGVkJywge1xuICAgICAgICAgIGZpbGU6IGNvbmZpZ0ZpbGUsXG4gICAgICAgICAgb2xkQ29uZmlnLFxuICAgICAgICAgIG5ld0NvbmZpZzogdGhpcy5jb25maWdcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICBjb25zb2xlLmxvZygnQ29uZmlndXJhdGlvbiByZWxvYWRlZCBzdWNjZXNzZnVsbHknKTtcbiAgICAgIH0sIDUwMCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoYEVycm9yIHJlbG9hZGluZyBjb25maWd1cmF0aW9uOiAke2Vycm9yfWApO1xuICAgICAgdGhpcy5lbWl0KCdjb25maWdSZWxvYWRFcnJvcicsIHsgZmlsZTogY29uZmlnRmlsZSwgZXJyb3IgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlIGNvbmZpZ3VyYXRpb24gZmlsZSBzeW50YXhcbiAgICovXG4gIHZhbGlkYXRlQ29uZmlnRmlsZShmaWxlUGF0aDogc3RyaW5nKTogVmFsaWRhdGlvblJlc3VsdCB7XG4gICAgY29uc3QgZXJyb3JzOiBzdHJpbmdbXSA9IFtdO1xuICAgIGNvbnN0IHdhcm5pbmdzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgaWYgKCFmcy5leGlzdHNTeW5jKGZpbGVQYXRoKSkge1xuICAgICAgZXJyb3JzLnB1c2goYENvbmZpZ3VyYXRpb24gZmlsZSBkb2VzIG5vdCBleGlzdDogJHtmaWxlUGF0aH1gKTtcbiAgICAgIHJldHVybiB7IGlzVmFsaWQ6IGZhbHNlLCBlcnJvcnMsIHdhcm5pbmdzIH07XG4gICAgfVxuXG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGNvbnRlbnQgPSBmcy5yZWFkRmlsZVN5bmMoZmlsZVBhdGgsICd1dGY4Jyk7XG4gICAgICBjb25zdCBwYXJzZWQgPSBkb3RlbnYucGFyc2UoY29udGVudCk7XG4gICAgICBcbiAgICAgIC8vIENoZWNrIGZvciBjb21tb24gc3ludGF4IGlzc3Vlc1xuICAgICAgY29uc3QgbGluZXMgPSBjb250ZW50LnNwbGl0KCdcXG4nKTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbGluZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgbGluZSA9IGxpbmVzW2ldLnRyaW0oKTtcbiAgICAgICAgaWYgKGxpbmUgJiYgIWxpbmUuc3RhcnRzV2l0aCgnIycpICYmICFsaW5lLmluY2x1ZGVzKCc9JykpIHtcbiAgICAgICAgICB3YXJuaW5ncy5wdXNoKGBMaW5lICR7aSArIDF9OiBNaXNzaW5nICc9JyBpbiBjb25maWd1cmF0aW9uIGxpbmU6ICR7bGluZX1gKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBmb3IgZHVwbGljYXRlIGtleXNcbiAgICAgIGNvbnN0IGtleXMgPSBPYmplY3Qua2V5cyhwYXJzZWQpO1xuICAgICAgY29uc3QgZHVwbGljYXRlcyA9IGtleXMuZmlsdGVyKChrZXksIGluZGV4KSA9PiBrZXlzLmluZGV4T2Yoa2V5KSAhPT0gaW5kZXgpO1xuICAgICAgaWYgKGR1cGxpY2F0ZXMubGVuZ3RoID4gMCkge1xuICAgICAgICBlcnJvcnMucHVzaChgRHVwbGljYXRlIGNvbmZpZ3VyYXRpb24ga2V5czogJHtkdXBsaWNhdGVzLmpvaW4oJywgJyl9YCk7XG4gICAgICB9XG5cbiAgICAgIC8vIENoZWNrIGZvciBlbXB0eSB2YWx1ZXNcbiAgICAgIGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKHBhcnNlZCkpIHtcbiAgICAgICAgaWYgKHZhbHVlID09PSAnJykge1xuICAgICAgICAgIHdhcm5pbmdzLnB1c2goYEVtcHR5IHZhbHVlIGZvciBjb25maWd1cmF0aW9uIGtleTogJHtrZXl9YCk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBlcnJvcnMucHVzaChgRmFpbGVkIHRvIHBhcnNlIGNvbmZpZ3VyYXRpb24gZmlsZTogJHtlcnJvcn1gKTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgaXNWYWxpZDogZXJyb3JzLmxlbmd0aCA9PT0gMCxcbiAgICAgIGVycm9ycyxcbiAgICAgIHdhcm5pbmdzXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY29uZmlndXJhdGlvbiBmaWxlIHN0YXR1c1xuICAgKi9cbiAgZ2V0Q29uZmlnRmlsZVN0YXR1cygpOiB7IGZpbGU6IHN0cmluZzsgZXhpc3RzOiBib29sZWFuOyBsYXN0TW9kaWZpZWQ/OiBEYXRlOyBzaXplPzogbnVtYmVyIH1bXSB7XG4gICAgY29uc3QgY29uZmlnRmlsZXMgPSBbXG4gICAgICBwYXRoLmpvaW4odGhpcy5jb25maWdEaXIsICdzaGFyZWQuZW52JyksXG4gICAgICBwYXRoLmpvaW4odGhpcy5jb25maWdEaXIsIGAke3RoaXMuZW52aXJvbm1lbnR9LmVudmApXG4gICAgXTtcblxuICAgIHJldHVybiBjb25maWdGaWxlcy5tYXAoZmlsZSA9PiB7XG4gICAgICBjb25zdCBleGlzdHMgPSBmcy5leGlzdHNTeW5jKGZpbGUpO1xuICAgICAgbGV0IGxhc3RNb2RpZmllZDogRGF0ZSB8IHVuZGVmaW5lZDtcbiAgICAgIGxldCBzaXplOiBudW1iZXIgfCB1bmRlZmluZWQ7XG5cbiAgICAgIGlmIChleGlzdHMpIHtcbiAgICAgICAgY29uc3Qgc3RhdHMgPSBmcy5zdGF0U3luYyhmaWxlKTtcbiAgICAgICAgbGFzdE1vZGlmaWVkID0gc3RhdHMubXRpbWU7XG4gICAgICAgIHNpemUgPSBzdGF0cy5zaXplO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4ge1xuICAgICAgICBmaWxlOiBwYXRoLmJhc2VuYW1lKGZpbGUpLFxuICAgICAgICBleGlzdHMsXG4gICAgICAgIGxhc3RNb2RpZmllZCxcbiAgICAgICAgc2l6ZVxuICAgICAgfTtcbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnVwIHJlc291cmNlc1xuICAgKi9cbiAgZGVzdHJveSgpOiB2b2lkIHtcbiAgICB0aGlzLnN0b3BXYXRjaGluZygpO1xuICAgIHRoaXMucmVtb3ZlQWxsTGlzdGVuZXJzKCk7XG4gICAgdGhpcy5jb25maWcgPSBudWxsO1xuICAgIHRoaXMuY29uZmlnT3ZlcnJpZGVzLmNsZWFyKCk7XG4gIH1cblxuICAvKipcbiAgICogQnVpbGQgY29uZmlndXJhdGlvbiBvYmplY3QgZnJvbSBlbnZpcm9ubWVudCB2YXJpYWJsZXNcbiAgICovXG4gIHByaXZhdGUgYnVpbGRDb25maWdGcm9tRW52KCk6IEVudmlyb25tZW50Q29uZmlnIHtcbiAgICByZXR1cm4ge1xuICAgICAgbmFtZTogdGhpcy5lbnZpcm9ubWVudCxcbiAgICAgIGR5bmFtb2RiRW5kcG9pbnQ6IHByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UIHx8ICdodHRwOi8vbG9jYWxob3N0OjgwMDAnLFxuICAgICAgYXBpR2F0ZXdheUVuZHBvaW50OiBwcm9jZXNzLmVudi5BUElfR0FURVdBWV9FTkRQT0lOVCB8fCAnaHR0cDovL2xvY2FsaG9zdDozMDAwJyxcbiAgICAgIGxhbWJkYVRpbWVvdXQ6IHBhcnNlSW50KHByb2Nlc3MuZW52LkxBTUJEQV9USU1FT1VUIHx8ICczMCcpLFxuICAgICAgbG9nTGV2ZWw6IHByb2Nlc3MuZW52LkxPR19MRVZFTCB8fCAnaW5mbycsXG4gICAgICB0YWJsZXM6IHtcbiAgICAgICAgZG9jdG9yczogcHJvY2Vzcy5lbnYuRE9DVE9SU19UQUJMRSB8fCAnZG9jdG9ycycsXG4gICAgICAgIHBhdGllbnRzOiBwcm9jZXNzLmVudi5QQVRJRU5UU19UQUJMRSB8fCAncGF0aWVudHMnLFxuICAgICAgICBhcHBvaW50bWVudHM6IHByb2Nlc3MuZW52LkFQUE9JTlRNRU5UU19UQUJMRSB8fCAnYXBwb2ludG1lbnRzJyxcbiAgICAgICAgZG9jdG9yQmFzaWNJbmZvOiBwcm9jZXNzLmVudi5ET0NUT1JfQkFTSUNfSU5GT19UQUJMRSB8fCAndGhlcmFwaXN0cycsXG4gICAgICAgIGRvY3RvclByb2ZpbGU6IHByb2Nlc3MuZW52LkRPQ1RPUl9QUk9GSUxFX1RBQkxFIHx8ICd0aGVyYXBpc3QtcHJvZmlsZScsXG4gICAgICAgIGNvbnN1bHRhdGlvblNlcnZpY2VzOiBwcm9jZXNzLmVudi5DT05TVUxUQVRJT05fU0VSVklDRVNfVEFCTEUgfHwgJ2NvbnN1bHRhdGlvbi1zZXJ2aWNlcycsXG4gICAgICAgIGRvY3RvckF2YWlsYWJpbGl0eTogcHJvY2Vzcy5lbnYuRE9DVE9SX0FWQUlMQUJJTElUWV9UQUJMRSB8fCAndGhlcmFwaXN0LWF2YWlsYWJpbGl0eSdcbiAgICAgIH0sXG4gICAgICBzZXJ2ZXI6IHtcbiAgICAgICAgcHJveHlQb3J0OiBwYXJzZUludChwcm9jZXNzLmVudi5QUk9YWV9QT1JUIHx8ICczMDAxJyksXG4gICAgICAgIHNhbVBvcnQ6IHBhcnNlSW50KHByb2Nlc3MuZW52LlNBTV9QT1JUIHx8ICczMDAwJyksXG4gICAgICAgIGFwaUV4cGxvcmVyUG9ydDogcGFyc2VJbnQocHJvY2Vzcy5lbnYuQVBJX0VYUExPUkVSX1BPUlQgfHwgJzgwODAnKSxcbiAgICAgICAgZHluYW1vUG9ydDogcGFyc2VJbnQocHJvY2Vzcy5lbnYuRFlOQU1PREJfUE9SVCB8fCAnODAwMCcpXG4gICAgICB9LFxuICAgICAgYnVpbGQ6IHtcbiAgICAgICAgd2F0Y2hNb2RlOiBwcm9jZXNzLmVudi5XQVRDSF9NT0RFID09PSAndHJ1ZScsXG4gICAgICAgIGhvdFN3YXBFbmFibGVkOiBwcm9jZXNzLmVudi5IT1RfU1dBUF9FTkFCTEVEID09PSAndHJ1ZScsXG4gICAgICAgIGJ1aWxkVGltZW91dDogcGFyc2VJbnQocHJvY2Vzcy5lbnYuQlVJTERfVElNRU9VVCB8fCAnNjAnKSxcbiAgICAgICAgcGFyYWxsZWxCdWlsZHM6IHByb2Nlc3MuZW52LlBBUkFMTEVMX0JVSUxEUyA9PT0gJ3RydWUnXG4gICAgICB9LFxuICAgICAgZGF0YWJhc2U6IHtcbiAgICAgICAgZW5kcG9pbnQ6IHByb2Nlc3MuZW52LkRZTkFNT0RCX0VORFBPSU5UIHx8ICdodHRwOi8vbG9jYWxob3N0OjgwMDAnLFxuICAgICAgICByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfHwgJ3VzLWVhc3QtMScsXG4gICAgICAgIGFjY2Vzc0tleUlkOiBwcm9jZXNzLmVudi5BV1NfQUNDRVNTX0tFWV9JRCB8fCAnbG9jYWwnLFxuICAgICAgICBzZWNyZXRBY2Nlc3NLZXk6IHByb2Nlc3MuZW52LkFXU19TRUNSRVRfQUNDRVNTX0tFWSB8fCAnbG9jYWwnXG4gICAgICB9LFxuICAgICAgbG9nZ2luZzoge1xuICAgICAgICBsZXZlbDogcHJvY2Vzcy5lbnYuTE9HX0xFVkVMIHx8ICdpbmZvJyxcbiAgICAgICAgZW5hYmxlRmlsZUxvZ2dpbmc6IHByb2Nlc3MuZW52LkVOQUJMRV9GSUxFX0xPR0dJTkcgPT09ICd0cnVlJyxcbiAgICAgICAgbG9nRGlyZWN0b3J5OiBwcm9jZXNzLmVudi5MT0dfRElSRUNUT1JZIHx8ICcuL2xvZ3MnXG4gICAgICB9LFxuICAgICAgdGVzdGluZzoge1xuICAgICAgICBhdXRvVmFsaWRhdGlvbjogcHJvY2Vzcy5lbnYuQVVUT19WQUxJREFUSU9OID09PSAndHJ1ZScsXG4gICAgICAgIHRlc3REYXRhU2V0OiBwcm9jZXNzLmVudi5URVNUX0RBVEFfU0VUIHx8ICdiYXNpYycsXG4gICAgICAgIHZhbGlkYXRpb25UaW1lb3V0OiBwYXJzZUludChwcm9jZXNzLmVudi5WQUxJREFUSU9OX1RJTUVPVVQgfHwgJzMwJylcbiAgICAgIH1cbiAgICB9O1xuICB9XG59XG5cbi8vIEV4cG9ydCBzaW5nbGV0b24gaW5zdGFuY2VcbmV4cG9ydCBjb25zdCBjb25maWdNYW5hZ2VyID0gbmV3IENvbmZpZ01hbmFnZXIoXG4gIChwcm9jZXNzLmVudi5OT0RFX0VOViBhcyAnbG9jYWwnIHwgJ2F3cycgfCAndGVzdCcpIHx8ICdsb2NhbCdcbik7Il19