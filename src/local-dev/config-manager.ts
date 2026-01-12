import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { EventEmitter } from 'events';

export interface EnvironmentConfig {
  name: string;
  dynamodbEndpoint: string;
  apiGatewayEndpoint: string;
  lambdaTimeout: number;
  logLevel: string;
  tables: Record<string, string>;
  server: {
    proxyPort: number;
    samPort: number;
    apiExplorerPort: number;
    dynamoPort: number;
  };
  build: {
    watchMode: boolean;
    hotSwapEnabled: boolean;
    buildTimeout: number;
    parallelBuilds: boolean;
  };
  database: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
  };
  logging: {
    level: string;
    enableFileLogging: boolean;
    logDirectory: string;
  };
  testing: {
    autoValidation: boolean;
    testDataSet: string;
    validationTimeout: number;
  };
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ConfigOverride {
  key: string;
  value: any;
  source: 'env' | 'file' | 'override';
}

export interface ConfigMergeResult {
  config: EnvironmentConfig;
  overrides: ConfigOverride[];
  conflicts: string[];
}

export class ConfigManager extends EventEmitter {
  private environment: 'local' | 'aws' | 'test';
  private config: EnvironmentConfig | null = null;
  private configDir: string;
  private configOverrides: Map<string, ConfigOverride> = new Map();
  private watchers: fs.FSWatcher[] = [];
  private isWatching: boolean = false;

  constructor(environment: 'local' | 'aws' | 'test' = 'local') {
    super();
    this.environment = environment;
    this.configDir = path.join(__dirname, 'config');
  }

  /**
   * Load configuration for the current environment
   */
  loadConfig(): EnvironmentConfig {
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
  reloadConfig(): EnvironmentConfig {
    this.config = null;
    this.clearEnvironmentVariables();
    return this.loadConfig();
  }

  /**
   * Merge configurations from multiple sources
   */
  private mergeConfigurations(): ConfigMergeResult {
    const overrides: ConfigOverride[] = [];
    const conflicts: string[] = [];
    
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
  private loadConfigFile(
    configData: Record<string, string>,
    filename: string,
    overrides: ConfigOverride[],
    conflicts: string[],
    originalEnv: Record<string, string | undefined>
  ): void {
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
  private applyOverrides(): void {
    if (!this.config) return;
    
    for (const [key, override] of this.configOverrides) {
      this.setNestedValue(this.config, key, override.value);
    }
  }

  /**
   * Set a nested value in the configuration object
   */
  private setNestedValue(obj: any, path: string, value: any): void {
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
  private clearEnvironmentVariables(): void {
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
  validateConfig(): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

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
  private validateConfigSchema(config: EnvironmentConfig, errors: string[], warnings: string[]): void {
    // Validate required fields
    const requiredFields = [
      'name',
      'dynamodbEndpoint',
      'lambdaTimeout',
      'logLevel'
    ];

    for (const field of requiredFields) {
      if (!config[field as keyof EnvironmentConfig]) {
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
      } else if (typeof value !== field.type) {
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
      } else if (!/^[a-zA-Z0-9_-]+$/.test(tableName)) {
        warnings.push(`Table name ${tableName} contains special characters`);
      }
    }
  }

  /**
   * Validate business rules
   */
  private validateBusinessRules(config: EnvironmentConfig, errors: string[], warnings: string[]): void {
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
      } else if (port < 1024) {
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
  private validateEnvironmentRules(config: EnvironmentConfig, errors: string[], warnings: string[]): void {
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
  private validateLocalEnvironment(config: EnvironmentConfig, errors: string[], warnings: string[]): void {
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
  private validateTestEnvironment(config: EnvironmentConfig, errors: string[], warnings: string[]): void {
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
  private validateAwsEnvironment(config: EnvironmentConfig, errors: string[], warnings: string[]): void {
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
  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Detect missing configuration and provide suggestions
   */
  detectMissingConfiguration(): string[] {
    const suggestions: string[] = [];
    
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
  getTableNames(): Record<string, string> {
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
  getEnvironment(): string {
    return this.environment;
  }

  /**
   * Check if running in local development mode
   */
  isLocal(): boolean {
    return this.environment === 'local';
  }

  /**
   * Check if running in test mode
   */
  isTest(): boolean {
    return this.environment === 'test';
  }

  /**
   * Get configuration value by key with optional default
   */
  get<T>(key: string, defaultValue?: T): T | undefined {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }

    const keys = key.split('.');
    let value: any = this.config;

    for (const k of keys) {
      value = value?.[k];
      if (value === undefined) {
        break;
      }
    }

    return value !== undefined ? value : defaultValue;
  }

  /**
   * Set configuration override
   */
  setOverride(key: string, value: any, source: 'env' | 'override' = 'override'): void {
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
  removeOverride(key: string): boolean {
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
  getOverrides(): ConfigOverride[] {
    return Array.from(this.configOverrides.values());
  }

  /**
   * Inject environment variables from configuration
   */
  injectEnvironmentVariables(): void {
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
  getEnvironmentVariables(): Record<string, string> {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }

    const envVars: Record<string, string> = {};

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
  startWatching(): void {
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
  stopWatching(): void {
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
  private handleConfigFileChange(configFile: string): void {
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
    } catch (error) {
      console.error(`Error reloading configuration: ${error}`);
      this.emit('configReloadError', { file: configFile, error });
    }
  }

  /**
   * Validate configuration file syntax
   */
  validateConfigFile(filePath: string): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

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

    } catch (error) {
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
  getConfigFileStatus(): { file: string; exists: boolean; lastModified?: Date; size?: number }[] {
    const configFiles = [
      path.join(this.configDir, 'shared.env'),
      path.join(this.configDir, `${this.environment}.env`)
    ];

    return configFiles.map(file => {
      const exists = fs.existsSync(file);
      let lastModified: Date | undefined;
      let size: number | undefined;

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
  destroy(): void {
    this.stopWatching();
    this.removeAllListeners();
    this.config = null;
    this.configOverrides.clear();
  }

  /**
   * Build configuration object from environment variables
   */
  private buildConfigFromEnv(): EnvironmentConfig {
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
        doctorBasicInfo: process.env.DOCTOR_BASIC_INFO_TABLE || 'therapist-basic-info',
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

// Export singleton instance
export const configManager = new ConfigManager(
  (process.env.NODE_ENV as 'local' | 'aws' | 'test') || 'local'
);