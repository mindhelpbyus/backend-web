import { PrismaClient } from '@prisma/client';
import { Logger } from '../shared/logger';
import { getDatabaseOperationLogger } from './database-operation-logger';
import { getDatabaseSecurityConfig } from './database-security-config';
import { getSecretsManagerService } from './secrets-manager-service';

const logger = new Logger('PrismaClient');
const dbOpLogger = getDatabaseOperationLogger();
const securityConfig = getDatabaseSecurityConfig();
const secretsManager = getSecretsManagerService();

// Add global prisma object to persist across require cache clearing in local runner
declare global {
  var prisma: PrismaClient | undefined;
}

let prisma: PrismaClient;
let databaseUrlPromise: Promise<string> | null = null;

/**
 * Build database URL with SSL/TLS configuration
 * Retrieves URL from Secrets Manager if DATABASE_SECRET_NAME is set, otherwise uses DATABASE_URL
 */
async function buildDatabaseUrl(): Promise<string> {
  // Use cached promise to avoid multiple concurrent requests
  if (databaseUrlPromise) {
    return databaseUrlPromise;
  }

  databaseUrlPromise = (async () => {
    try {
      // Try to get from Secrets Manager first
      const baseUrl = await secretsManager.getDatabaseUrl();
      return securityConfig.buildDatabaseUrl(baseUrl);
    } catch (error) {
      logger.error('Failed to build database URL', { error });
      throw error;
    }
  })();

  return databaseUrlPromise;
}

/**
 * Initialize and return Prisma Client
 * Uses singleton pattern to reuse connection across Lambda invocations
 * Includes SSL/TLS configuration and enhanced logging
 */
async function getPrismaClient(): Promise<PrismaClient> {
  if (!global.prisma) {
    const databaseUrl = await buildDatabaseUrl();

    global.prisma = new PrismaClient({
      datasources: {
        db: {
          url: databaseUrl,
        },
      },
      log:
        process.env.NODE_ENV === 'production'
          ? ['error', 'warn']
          : ['query', 'error', 'warn', 'info'],
      errorFormat: 'pretty',
    });

    // Setup event listeners for monitoring
    setupPrismaEventListeners(global.prisma);

    // Log security configuration
    securityConfig.logSecurityConfiguration();
  }

  prisma = global.prisma;
  return prisma;
}

/**
 * Setup Prisma event listeners for comprehensive logging
 */
function setupPrismaEventListeners(client: PrismaClient): void {
  // Log queries in debug mode
  (client as any).$on('query', (e: any) => {
    if (process.env.LOG_LEVEL === 'debug') {
      dbOpLogger.logQueryMetrics(
        e.query,
        e.duration,
        undefined,
        {
          operation: 'prisma_query',
          timestamp: e.timestamp.toISOString(),
        }
      );
    }
  });

  // Log errors
  (client as any).$on('error', (e: any) => {
    const errorCode = (e as any).code;

    // Log SSL/TLS specific errors
    if (errorCode === 'ECONNREFUSED' || errorCode === 'ENOTFOUND' || errorCode === 'ECONNRESET') {
      dbOpLogger.logConnectionError(e as Error, {
        sslEnabled: securityConfig.isSSLEnabled(),
        iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
      });
    } else {
      dbOpLogger.getLogger().error('Prisma error event', {
        message: e.message,
        code: errorCode,
        operation: 'prisma_error',
      });
    }
  });

  // Log warnings
  (client as any).$on('warn', (e: any) => {
    dbOpLogger.getLogger().warn('Prisma warning', {
      message: e.message,
      operation: 'prisma_warning',
    });
  });

  logger.info('Prisma event listeners configured');
}

/**
 * Connect to database
 */
export async function connectDatabase(): Promise<void> {
  try {
    const client = await getPrismaClient();
    await client.$connect();
    logger.info('Database connection established');
  } catch (error) {
    logger.error('Failed to connect to database', { error });
    throw error;
  }
}

/**
 * Disconnect from database
 */
export async function disconnectDatabase(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    logger.info('Database connection closed');
  }
}

/**
 * Get Prisma Client instance
 */
export async function getPrisma(): Promise<PrismaClient> {
  return getPrismaClient();
}

export default getPrismaClient;
