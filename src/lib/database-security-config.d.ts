/**
 * SSL/TLS configuration options
 */
export declare enum SSLMode {
    DISABLE = "disable",
    ALLOW = "allow",
    PREFER = "prefer",
    REQUIRE = "require"
}
/**
 * Manages database security configuration including SSL/TLS and IAM authentication
 */
export declare class DatabaseSecurityConfig {
    private sslMode;
    private sslCertPath?;
    private iamAuthEnabled;
    private enforceSSL;
    constructor();
    /**
     * Parse SSL mode from environment variable
     */
    private parseSSLMode;
    /**
     * Validate security configuration
     */
    private validateConfiguration;
    /**
     * Build database URL with SSL/TLS parameters
     */
    buildDatabaseUrl(baseUrl: string): string;
    /**
     * Get SSL/TLS configuration
     */
    getSSLConfig(): {
        mode: SSLMode;
        certPath?: string;
        enforced: boolean;
    };
    /**
     * Get IAM authentication configuration
     */
    getIAMConfig(): {
        enabled: boolean;
        region?: string;
        endpoint?: string;
    };
    /**
     * Check if SSL is enabled
     */
    isSSLEnabled(): boolean;
    /**
     * Check if SSL is enforced
     */
    isSSLEnforced(): boolean;
    /**
     * Check if IAM authentication is enabled
     */
    isIAMAuthEnabled(): boolean;
    /**
     * Get security summary for logging
     */
    getSecuritySummary(): {
        sslEnabled: boolean;
        sslMode: string;
        sslEnforced: boolean;
        iamAuthEnabled: boolean;
        environment: string;
    };
    /**
     * Log security configuration
     */
    logSecurityConfiguration(): void;
}
export declare function getDatabaseSecurityConfig(): DatabaseSecurityConfig;
