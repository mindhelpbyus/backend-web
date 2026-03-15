import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { Logger } from '../shared/logger';

const logger = new Logger('SecretsManagerService');

/**
 * Service for retrieving database credentials from AWS Secrets Manager
 * Supports both direct DATABASE_URL and individual credential components
 */
export class SecretsManagerService {
  private client: SecretsManagerClient;
  private secretCache: Map<string, { value: string; timestamp: number }> = new Map();
  private cacheTTL: number = 3600000; // 1 hour in milliseconds

  constructor() {
    this.client = new SecretsManagerClient({
      region: process.env.AWS_REGION || 'us-east-1',
    });
  }

  /**
   * Get database URL from Secrets Manager or environment
   * Priority: Secrets Manager > Environment variable
   */
  async getDatabaseUrl(): Promise<string> {
    // First check environment variable
    if (process.env.DATABASE_URL) {
      logger.debug('Using DATABASE_URL from environment');
      return process.env.DATABASE_URL;
    }

    // Try to get from Secrets Manager
    const secretName = process.env.DATABASE_SECRET_NAME;
    if (!secretName) {
      throw new Error(
        'DATABASE_URL environment variable or DATABASE_SECRET_NAME must be set'
      );
    }

    try {
      const secret = await this.getSecret(secretName);
      const secretObj = JSON.parse(secret);

      // Build URL from components if not directly provided
      if (secretObj.url) {
        return secretObj.url;
      }

      // RDS Secrets Manager secrets store username + password.
      // Host and dbname come from env vars set by CDK (DATABASE_HOST, DATABASE_NAME).
      const host = secretObj.host || process.env.DATABASE_HOST;
      const dbname = secretObj.dbname || process.env.DATABASE_NAME || 'telehealth_db';
      const port = secretObj.port || process.env.DATABASE_PORT || 5432;
      const username = secretObj.username;
      const password = secretObj.password;

      if (host && username && password && dbname) {
        const sslMode = process.env.DATABASE_SSL_MODE || 'require';
        const url = `postgresql://${username}:${encodeURIComponent(password)}@${host}:${port}/${dbname}?sslmode=${sslMode}`;
        logger.info('Built DATABASE_URL from Secrets Manager + environment');
        return url;
      }

      throw new Error('Invalid secret format: missing required fields (host, username, password, dbname)');
    } catch (error) {
      logger.error('Failed to retrieve database URL from Secrets Manager', { error });
      throw error;
    }
  }

  /**
   * Get a secret value from Secrets Manager with caching
   */
  async getSecret(secretName: string): Promise<string> {
    // Check cache first
    const cached = this.secretCache.get(secretName);
    if (cached && Date.now() - cached.timestamp < this.cacheTTL) {
      logger.debug(`Retrieved secret from cache: ${secretName}`);
      return cached.value;
    }

    try {
      logger.debug(`Retrieving secret from Secrets Manager: ${secretName}`);
      const command = new GetSecretValueCommand({ SecretId: secretName });
      const response = await this.client.send(command);

      let secretValue: string;
      if (response.SecretString) {
        secretValue = response.SecretString;
      } else if (response.SecretBinary) {
        secretValue = Buffer.from(response.SecretBinary).toString('utf-8');
      } else {
        throw new Error('Secret value not found');
      }

      // Cache the secret
      this.secretCache.set(secretName, {
        value: secretValue,
        timestamp: Date.now(),
      });

      logger.info(`Successfully retrieved secret: ${secretName}`);
      return secretValue;
    } catch (error) {
      logger.error(`Failed to retrieve secret: ${secretName}`, { error });
      throw error;
    }
  }

  /**
   * Clear secret cache
   */
  clearCache(): void {
    this.secretCache.clear();
    logger.debug('Secret cache cleared');
  }

  /**
   * Clear specific secret from cache
   */
  clearCacheEntry(secretName: string): void {
    this.secretCache.delete(secretName);
    logger.debug(`Cache entry cleared: ${secretName}`);
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    size: number;
    entries: string[];
  } {
    return {
      size: this.secretCache.size,
      entries: Array.from(this.secretCache.keys()),
    };
  }
}

/**
 * Create singleton instance
 */
let secretsManagerService: SecretsManagerService;

export function getSecretsManagerService(): SecretsManagerService {
  if (!secretsManagerService) {
    secretsManagerService = new SecretsManagerService();
  }
  return secretsManagerService;
}
