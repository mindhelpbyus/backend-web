import { Logger } from '../shared/logger';
import { getDatabaseOperationLogger } from './database-operation-logger';

const logger = new Logger('DatabaseSecurityConfig');
const dbOpLogger = getDatabaseOperationLogger();

/**
 * SSL/TLS configuration options
 */
export enum SSLMode {
  DISABLE = 'disable',
  ALLOW = 'allow',
  PREFER = 'prefer',
  REQUIRE = 'require',
}

/**
 * Manages database security configuration including SSL/TLS and IAM authentication
 */
export class DatabaseSecurityConfig {
  private sslMode: SSLMode;
  private sslCertPath?: string;
  private iamAuthEnabled: boolean;
  private enforceSSL: boolean;

  constructor() {
    this.sslMode = this.parseSSLMode(process.env.DATABASE_SSL_MODE || 'prefer');
    this.sslCertPath = process.env.DATABASE_SSL_CERT;
    this.iamAuthEnabled = process.env.DATABASE_IAM_AUTH === 'true';
    this.enforceSSL = process.env.NODE_ENV === 'production' && this.sslMode === SSLMode.REQUIRE;

    this.validateConfiguration();
  }

  /**
   * Parse SSL mode from environment variable
   */
  private parseSSLMode(mode: string): SSLMode {
    const normalizedMode = mode.toLowerCase();
    switch (normalizedMode) {
      case 'disable':
        return SSLMode.DISABLE;
      case 'allow':
        return SSLMode.ALLOW;
      case 'prefer':
        return SSLMode.PREFER;
      case 'require':
        return SSLMode.REQUIRE;
      default:
        logger.warn(`Unknown SSL mode: ${mode}, defaulting to 'prefer'`);
        return SSLMode.PREFER;
    }
  }

  /**
   * Validate security configuration
   */
  private validateConfiguration(): void {
    // Warn if SSL is not enforced in production
    if (process.env.NODE_ENV === 'production' && this.sslMode !== SSLMode.REQUIRE) {
      logger.warn('SSL/TLS is not enforced in production environment', {
        sslMode: this.sslMode,
        recommendation: 'Set DATABASE_SSL_MODE=require for production',
      });
    }

    // Validate SSL certificate path if provided
    if (this.sslCertPath) {
      logger.info('SSL certificate path configured', {
        certPath: this.sslCertPath,
      });
    }

    // Log IAM authentication status
    if (this.iamAuthEnabled) {
      logger.info('IAM database authentication enabled', {
        iamAuthEnabled: true,
      });
    }

    logger.info('Database security configuration validated', {
      sslMode: this.sslMode,
      iamAuthEnabled: this.iamAuthEnabled,
      enforceSSL: this.enforceSSL,
    });
  }

  /**
   * Build database URL with SSL/TLS parameters
   */
  buildDatabaseUrl(baseUrl: string): string {
    if (!baseUrl) {
      throw new Error('Base database URL is required');
    }

    let url = baseUrl;

    // Add SSL mode parameter
    const separator = url.includes('?') ? '&' : '?';
    url += `${separator}sslmode=${this.sslMode}`;

    // Add SSL certificate if provided
    if (this.sslCertPath) {
      url += `&sslcert=${encodeURIComponent(this.sslCertPath)}`;
    }

    // Add connection timeout
    const connectionTimeout = process.env.DATABASE_POOL_CONNECTION_TIMEOUT || '5000';
    url += `&connect_timeout=${Math.ceil(parseInt(connectionTimeout) / 1000)}`;

    return url;
  }

  /**
   * Get SSL/TLS configuration
   */
  getSSLConfig(): {
    mode: SSLMode;
    certPath?: string;
    enforced: boolean;
  } {
    return {
      mode: this.sslMode,
      certPath: this.sslCertPath,
      enforced: this.enforceSSL,
    };
  }

  /**
   * Get IAM authentication configuration
   */
  getIAMConfig(): {
    enabled: boolean;
    region?: string;
    endpoint?: string;
  } {
    return {
      enabled: this.iamAuthEnabled,
      region: process.env.AWS_REGION,
      endpoint: process.env.DATABASE_IAM_ENDPOINT,
    };
  }

  /**
   * Check if SSL is enabled
   */
  isSSLEnabled(): boolean {
    return this.sslMode !== SSLMode.DISABLE;
  }

  /**
   * Check if SSL is enforced
   */
  isSSLEnforced(): boolean {
    return this.enforceSSL;
  }

  /**
   * Check if IAM authentication is enabled
   */
  isIAMAuthEnabled(): boolean {
    return this.iamAuthEnabled;
  }

  /**
   * Get security summary for logging
   */
  getSecuritySummary(): {
    sslEnabled: boolean;
    sslMode: string;
    sslEnforced: boolean;
    iamAuthEnabled: boolean;
    environment: string;
  } {
    return {
      sslEnabled: this.isSSLEnabled(),
      sslMode: this.sslMode,
      sslEnforced: this.isSSLEnforced(),
      iamAuthEnabled: this.isIAMAuthEnabled(),
      environment: process.env.NODE_ENV || 'development',
    };
  }

  /**
   * Log security configuration
   */
  logSecurityConfiguration(): void {
    const summary = this.getSecuritySummary();
    logger.info('Database security configuration', summary);

    if (this.isSSLEnabled()) {
      dbOpLogger.logSSLConnection(
        this.sslMode,
        'TLS 1.2+',
        {
          sslEnforced: this.isSSLEnforced(),
          iamAuthEnabled: this.isIAMAuthEnabled(),
        }
      );
    }
  }
}

/**
 * Create singleton instance
 */
let securityConfig: DatabaseSecurityConfig;

export function getDatabaseSecurityConfig(): DatabaseSecurityConfig {
  if (!securityConfig) {
    securityConfig = new DatabaseSecurityConfig();
  }
  return securityConfig;
}
