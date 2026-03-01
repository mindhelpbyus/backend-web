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
export declare class ConfigManager extends EventEmitter {
    private environment;
    private config;
    private configDir;
    private configOverrides;
    private watchers;
    private isWatching;
    constructor(environment?: 'local' | 'aws' | 'test');
    /**
     * Load configuration for the current environment
     */
    loadConfig(): EnvironmentConfig;
    /**
     * Reload configuration from files
     */
    reloadConfig(): EnvironmentConfig;
    /**
     * Merge configurations from multiple sources
     */
    private mergeConfigurations;
    /**
     * Load configuration from a file and track overrides
     */
    private loadConfigFile;
    /**
     * Apply manual configuration overrides
     */
    private applyOverrides;
    /**
     * Set a nested value in the configuration object
     */
    private setNestedValue;
    /**
     * Clear environment variables loaded from config files
     */
    private clearEnvironmentVariables;
    /**
     * Validate the current configuration
     */
    validateConfig(): ValidationResult;
    /**
     * Validate configuration against schema
     */
    private validateConfigSchema;
    /**
     * Validate business rules
     */
    private validateBusinessRules;
    /**
     * Validate environment-specific rules
     */
    private validateEnvironmentRules;
    /**
     * Validate local environment specific rules
     */
    private validateLocalEnvironment;
    /**
     * Validate test environment specific rules
     */
    private validateTestEnvironment;
    /**
     * Validate AWS environment specific rules
     */
    private validateAwsEnvironment;
    /**
     * Check if a string is a valid URL
     */
    private isValidUrl;
    /**
     * Detect missing configuration and provide suggestions
     */
    detectMissingConfiguration(): string[];
    /**
     * Get table names mapping
     */
    getTableNames(): Record<string, string>;
    /**
     * Get database configuration
     */
    getDatabaseConfig(): {
        endpoint: string;
        region: string;
        accessKeyId: string;
        secretAccessKey: string;
    };
    /**
     * Get current environment name
     */
    getEnvironment(): string;
    /**
     * Check if running in local development mode
     */
    isLocal(): boolean;
    /**
     * Check if running in test mode
     */
    isTest(): boolean;
    /**
     * Get configuration value by key with optional default
     */
    get<T>(key: string, defaultValue?: T): T | undefined;
    /**
     * Set configuration override
     */
    setOverride(key: string, value: any, source?: 'env' | 'override'): void;
    /**
     * Remove configuration override
     */
    removeOverride(key: string): boolean;
    /**
     * Get all active overrides
     */
    getOverrides(): ConfigOverride[];
    /**
     * Inject environment variables from configuration
     */
    injectEnvironmentVariables(): void;
    /**
     * Get environment variables as object
     */
    getEnvironmentVariables(): Record<string, string>;
    /**
     * Start watching configuration files for changes
     */
    startWatching(): void;
    /**
     * Stop watching configuration files
     */
    stopWatching(): void;
    /**
     * Handle configuration file changes
     */
    private handleConfigFileChange;
    /**
     * Validate configuration file syntax
     */
    validateConfigFile(filePath: string): ValidationResult;
    /**
     * Get configuration file status
     */
    getConfigFileStatus(): {
        file: string;
        exists: boolean;
        lastModified?: Date;
        size?: number;
    }[];
    /**
     * Cleanup resources
     */
    destroy(): void;
    /**
     * Build configuration object from environment variables
     */
    private buildConfigFromEnv;
}
export declare const configManager: ConfigManager;
