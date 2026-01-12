import { PrismaClient } from '@prisma/client';
import { Logger } from '../shared/logger';
import { getDatabaseOperationLogger } from './database-operation-logger';
import { getDatabaseSecurityConfig } from './database-security-config';

const logger = new Logger('DatabaseConnectionManager');
const dbOpLogger = getDatabaseOperationLogger();
const securityConfig = getDatabaseSecurityConfig();

/**
 * Manages database connections for Lambda functions
 * Handles connection pooling, lifecycle, error recovery, SSL/TLS, and IAM authentication
 */
export class DatabaseConnectionManager {
  private static instance: DatabaseConnectionManager;
  private prisma: PrismaClient;
  private isConnected: boolean = false;
  private connectionAttempts: number = 0;
  private maxRetries: number = 3;

  private constructor() {
    this.prisma = new PrismaClient({
      log:
        process.env.NODE_ENV === 'production'
          ? ['error', 'warn']
          : ['query', 'error', 'warn'],
      errorFormat: 'pretty',
    });

    this.setupEventHandlers();
  }

  /**
   * Get singleton instance
   */
  static getInstance(): DatabaseConnectionManager {
    if (!DatabaseConnectionManager.instance) {
      DatabaseConnectionManager.instance = new DatabaseConnectionManager();
    }
    return DatabaseConnectionManager.instance;
  }

  /**
   * Setup event handlers for connection monitoring
   */
  private setupEventHandlers(): void {
    (this.prisma as any).$on('query', (e: any) => {
      if (process.env.LOG_LEVEL === 'debug') {
        logger.debug('Query executed', {
          query: e.query.substring(0, 100),
          duration: e.duration,
        });
      }
    });

    (this.prisma as any).$on('error', (e: any) => {
      const errorCode = (e as any).code;
      
      // Log SSL/TLS specific errors
      if (errorCode === 'ECONNREFUSED' || errorCode === 'ENOTFOUND' || errorCode === 'ECONNRESET') {
        dbOpLogger.logConnectionError(e as Error, {
          sslEnabled: securityConfig.isSSLEnabled(),
          iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
        });
      } else {
        logger.error('Prisma error event', {
          message: e.message,
          code: errorCode,
        });
      }
    });

    (this.prisma as any).$on('warn', (e: any) => {
      logger.warn('Prisma warning', {
        message: e.message,
      });
    });

    // Log SSL/TLS connection info on successful connection
    if (securityConfig.isSSLEnabled()) {
      logger.info('SSL/TLS encryption enabled for database connections', {
        sslConfig: securityConfig.getSSLConfig(),
        iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
      });
    }
  }

  /**
   * Initialize database connection with retry logic
   */
  async initialize(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    while (this.connectionAttempts < this.maxRetries) {
      try {
        await this.prisma.$connect();
        this.isConnected = true;
        this.connectionAttempts = 0;

        // Log successful connection with security details
        logger.info('Database connection established successfully', {
          securityConfig: securityConfig.getSecuritySummary(),
        });

        // Log SSL/TLS connection details
        if (securityConfig.isSSLEnabled()) {
          dbOpLogger.logSSLConnection(
            securityConfig.getSSLConfig().mode,
            'TLS 1.2+',
            {
              iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
            }
          );
        }

        return;
      } catch (error) {
        this.connectionAttempts++;
        const errorMessage = error instanceof Error ? error.message : String(error);

        logger.warn(`Database connection attempt ${this.connectionAttempts} failed`, {
          error: errorMessage,
          securityConfig: securityConfig.getSecuritySummary(),
        });

        if (this.connectionAttempts >= this.maxRetries) {
          logger.error('Failed to establish database connection after retries', {
            attempts: this.connectionAttempts,
            securityConfig: securityConfig.getSecuritySummary(),
          });

          // Log authentication error if IAM auth is enabled
          if (securityConfig.isIAMAuthEnabled()) {
            dbOpLogger.logAuthenticationError(
              'Failed to authenticate with IAM credentials',
              {
                attempts: this.connectionAttempts,
              }
            );
          }

          throw error;
        }

        // Exponential backoff
        const delay = Math.pow(2, this.connectionAttempts) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  /**
   * Cleanup database connection
   */
  async cleanup(): Promise<void> {
    if (this.isConnected && this.prisma) {
      try {
        await this.prisma.$disconnect();
        this.isConnected = false;
        logger.info('Database connection closed');
      } catch (error) {
        logger.error('Error closing database connection', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /**
   * Get Prisma client instance
   */
  getClient(): PrismaClient {
    if (!this.isConnected) {
      throw new Error('Database connection not initialized. Call initialize() first.');
    }
    return this.prisma;
  }

  /**
   * Check if connection is active
   */
  isConnectionActive(): boolean {
    return this.isConnected;
  }

  /**
   * Execute a query with automatic connection management
   */
  async executeQuery<T>(
    queryFn: (client: PrismaClient) => Promise<T>
  ): Promise<T> {
    try {
      if (!this.isConnected) {
        await this.initialize();
      }
      return await queryFn(this.prisma);
    } catch (error) {
      logger.error('Query execution failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Execute a transaction
   */
  async executeTransaction<T>(
    transactionFn: (client: PrismaClient) => Promise<T>
  ): Promise<T> {
    try {
      if (!this.isConnected) {
        await this.initialize();
      }

      return await this.prisma.$transaction(async (tx) => {
        return await transactionFn(tx as PrismaClient);
      });
    } catch (error) {
      logger.error('Transaction execution failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get connection pool metrics
   */
  async getMetrics(): Promise<{
    isConnected: boolean;
    connectionAttempts: number;
  }> {
    return {
      isConnected: this.isConnected,
      connectionAttempts: this.connectionAttempts,
    };
  }

  /**
   * Get security configuration details
   */
  getSecurityConfig(): {
    sslEnabled: boolean;
    sslConfig: {
      mode: string;
      certPath?: string;
      enforced: boolean;
    };
    iamAuthEnabled: boolean;
  } {
    return {
      sslEnabled: securityConfig.isSSLEnabled(),
      sslConfig: securityConfig.getSSLConfig(),
      iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
    };
  }
}

/**
 * Export singleton instance
 */
export const dbManager = DatabaseConnectionManager.getInstance();
