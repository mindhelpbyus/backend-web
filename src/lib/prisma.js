"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDatabase = connectDatabase;
exports.disconnectDatabase = disconnectDatabase;
exports.getPrisma = getPrisma;
const client_1 = require("@prisma/client");
const logger_1 = require("../shared/logger");
const database_operation_logger_1 = require("./database-operation-logger");
const database_security_config_1 = require("./database-security-config");
const secrets_manager_service_1 = require("./secrets-manager-service");
const logger = new logger_1.Logger('PrismaClient');
const dbOpLogger = (0, database_operation_logger_1.getDatabaseOperationLogger)();
const securityConfig = (0, database_security_config_1.getDatabaseSecurityConfig)();
const secretsManager = (0, secrets_manager_service_1.getSecretsManagerService)();
let prisma;
let databaseUrlPromise = null;
/**
 * Build database URL with SSL/TLS configuration
 * Retrieves URL from Secrets Manager if DATABASE_SECRET_NAME is set, otherwise uses DATABASE_URL
 */
async function buildDatabaseUrl() {
    // Use cached promise to avoid multiple concurrent requests
    if (databaseUrlPromise) {
        return databaseUrlPromise;
    }
    databaseUrlPromise = (async () => {
        try {
            // Try to get from Secrets Manager first
            const baseUrl = await secretsManager.getDatabaseUrl();
            return securityConfig.buildDatabaseUrl(baseUrl);
        }
        catch (error) {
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
async function getPrismaClient() {
    if (!global.prisma) {
        const databaseUrl = await buildDatabaseUrl();
        global.prisma = new client_1.PrismaClient({
            datasources: {
                db: {
                    url: databaseUrl,
                },
            },
            log: process.env.NODE_ENV === 'production'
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
function setupPrismaEventListeners(client) {
    // Log queries in debug mode
    client.$on('query', (e) => {
        if (process.env.LOG_LEVEL === 'debug') {
            dbOpLogger.logQueryMetrics(e.query, e.duration, undefined, {
                operation: 'prisma_query',
                timestamp: e.timestamp.toISOString(),
            });
        }
    });
    // Log errors
    client.$on('error', (e) => {
        const errorCode = e.code;
        // Log SSL/TLS specific errors
        if (errorCode === 'ECONNREFUSED' || errorCode === 'ENOTFOUND' || errorCode === 'ECONNRESET') {
            dbOpLogger.logConnectionError(e, {
                sslEnabled: securityConfig.isSSLEnabled(),
                iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
            });
        }
        else {
            dbOpLogger.getLogger().error('Prisma error event', {
                message: e.message,
                code: errorCode,
                operation: 'prisma_error',
            });
        }
    });
    // Log warnings
    client.$on('warn', (e) => {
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
async function connectDatabase() {
    try {
        const client = await getPrismaClient();
        await client.$connect();
        logger.info('Database connection established');
    }
    catch (error) {
        logger.error('Failed to connect to database', { error });
        throw error;
    }
}
/**
 * Disconnect from database
 */
async function disconnectDatabase() {
    if (prisma) {
        await prisma.$disconnect();
        logger.info('Database connection closed');
    }
}
/**
 * Get Prisma Client instance
 */
async function getPrisma() {
    return getPrismaClient();
}
exports.default = getPrismaClient;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoicHJpc21hLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsicHJpc21hLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7O0FBZ0lBLDBDQVNDO0FBS0QsZ0RBS0M7QUFLRCw4QkFFQztBQTFKRCwyQ0FBOEM7QUFDOUMsNkNBQTBDO0FBQzFDLDJFQUF5RTtBQUN6RSx5RUFBdUU7QUFDdkUsdUVBQXFFO0FBRXJFLE1BQU0sTUFBTSxHQUFHLElBQUksZUFBTSxDQUFDLGNBQWMsQ0FBQyxDQUFDO0FBQzFDLE1BQU0sVUFBVSxHQUFHLElBQUEsc0RBQTBCLEdBQUUsQ0FBQztBQUNoRCxNQUFNLGNBQWMsR0FBRyxJQUFBLG9EQUF5QixHQUFFLENBQUM7QUFDbkQsTUFBTSxjQUFjLEdBQUcsSUFBQSxrREFBd0IsR0FBRSxDQUFDO0FBT2xELElBQUksTUFBb0IsQ0FBQztBQUN6QixJQUFJLGtCQUFrQixHQUEyQixJQUFJLENBQUM7QUFFdEQ7OztHQUdHO0FBQ0gsS0FBSyxVQUFVLGdCQUFnQjtJQUM3QiwyREFBMkQ7SUFDM0QsSUFBSSxrQkFBa0IsRUFBRSxDQUFDO1FBQ3ZCLE9BQU8sa0JBQWtCLENBQUM7SUFDNUIsQ0FBQztJQUVELGtCQUFrQixHQUFHLENBQUMsS0FBSyxJQUFJLEVBQUU7UUFDL0IsSUFBSSxDQUFDO1lBQ0gsd0NBQXdDO1lBQ3hDLE1BQU0sT0FBTyxHQUFHLE1BQU0sY0FBYyxDQUFDLGNBQWMsRUFBRSxDQUFDO1lBQ3RELE9BQU8sY0FBYyxDQUFDLGdCQUFnQixDQUFDLE9BQU8sQ0FBQyxDQUFDO1FBQ2xELENBQUM7UUFBQyxPQUFPLEtBQUssRUFBRSxDQUFDO1lBQ2YsTUFBTSxDQUFDLEtBQUssQ0FBQyw4QkFBOEIsRUFBRSxFQUFFLEtBQUssRUFBRSxDQUFDLENBQUM7WUFDeEQsTUFBTSxLQUFLLENBQUM7UUFDZCxDQUFDO0lBQ0gsQ0FBQyxDQUFDLEVBQUUsQ0FBQztJQUVMLE9BQU8sa0JBQWtCLENBQUM7QUFDNUIsQ0FBQztBQUVEOzs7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QUUsQ0FBQztRQUN2QyxNQUFNLE1BQU0sQ0FBQyxRQUFRLEVBQUUsQ0FBQztRQUN4QixNQUFNLENBQUMsSUFBSSxDQUFDLGlDQUFpQyxDQUFDLENBQUM7SUFDakQsQ0FBQztJQUFDLE9BQU8sS0FBSyxFQUFFLENBQUM7UUFDZixNQUFNLENBQUMsS0FBSyxDQUFDLCtCQUErQixFQUFFLEVBQUUsS0FBSyxFQUFFLENBQUMsQ0FBQztRQUN6RCxNQUFNLEtBQUssQ0FBQztJQUNkLENBQUM7QUFDSCxDQUFDO0FBRUQ7O0dBRUc7QUFDSSxLQUFLLFVBQVUsa0JBQWtCO0lBQ3RDLElBQUksTUFBTSxFQUFFLENBQUM7UUFDWCxNQUFNLE1BQU0sQ0FBQyxXQUFXLEVBQUUsQ0FBQztRQUMzQixNQUFNLENBQUMsSUFBSSxDQUFDLDRCQUE0QixDQUFDLENBQUM7SUFDNUMsQ0FBQztBQUNILENBQUM7QUFFRDs7R0FFRztBQUNJLEtBQUssVUFBVSxTQUFTO0lBQzdCLE9BQU8sZUFBZSxFQUFFLENBQUM7QUFDM0IsQ0FBQztBQUVELGtCQUFlLGVBQWUsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IFByaXNtYUNsaWVudCB9IGZyb20gJ0BwcmlzbWEvY2xpZW50JztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL3NoYXJlZC9sb2dnZXInO1xuaW1wb3J0IHsgZ2V0RGF0YWJhc2VPcGVyYXRpb25Mb2dnZXIgfSBmcm9tICcuL2RhdGFiYXNlLW9wZXJhdGlvbi1sb2dnZXInO1xuaW1wb3J0IHsgZ2V0RGF0YWJhc2VTZWN1cml0eUNvbmZpZyB9IGZyb20gJy4vZGF0YWJhc2Utc2VjdXJpdHktY29uZmlnJztcbmltcG9ydCB7IGdldFNlY3JldHNNYW5hZ2VyU2VydmljZSB9IGZyb20gJy4vc2VjcmV0cy1tYW5hZ2VyLXNlcnZpY2UnO1xuXG5jb25zdCBsb2dnZXIgPSBuZXcgTG9nZ2VyKCdQcmlzbWFDbGllbnQnKTtcbmNvbnN0IGRiT3BMb2dnZXIgPSBnZXREYXRhYmFzZU9wZXJhdGlvbkxvZ2dlcigpO1xuY29uc3Qgc2VjdXJpdHlDb25maWcgPSBnZXREYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5jb25zdCBzZWNyZXRzTWFuYWdlciA9IGdldFNlY3JldHNNYW5hZ2VyU2VydmljZSgpO1xuXG4vLyBBZGQgZ2xvYmFsIHByaXNtYSBvYmplY3QgdG8gcGVyc2lzdCBhY3Jvc3MgcmVxdWlyZSBjYWNoZSBjbGVhcmluZyBpbiBsb2NhbCBydW5uZXJcbmRlY2xhcmUgZ2xvYmFsIHtcbiAgdmFyIHByaXNtYTogUHJpc21hQ2xpZW50IHwgdW5kZWZpbmVkO1xufVxuXG5sZXQgcHJpc21hOiBQcmlzbWFDbGllbnQ7XG5sZXQgZGF0YWJhc2VVcmxQcm9taXNlOiBQcm9taXNlPHN0cmluZz4gfCBudWxsID0gbnVsbDtcblxuLyoqXG4gKiBCdWlsZCBkYXRhYmFzZSBVUkwgd2l0aCBTU0wvVExTIGNvbmZpZ3VyYXRpb25cbiAqIFJldHJpZXZlcyBVUkwgZnJvbSBTZWNyZXRzIE1hbmFnZXIgaWYgREFUQUJBU0VfU0VDUkVUX05BTUUgaXMgc2V0LCBvdGhlcndpc2UgdXNlcyBEQVRBQkFTRV9VUkxcbiAqL1xuYXN5bmMgZnVuY3Rpb24gYnVpbGREYXRhYmFzZVVybCgpOiBQcm9taXNlPHN0cmluZz4ge1xuICAvLyBVc2UgY2FjaGVkIHByb21pc2UgdG8gYXZvaWQgbXVsdGlwbGUgY29uY3VycmVudCByZXF1ZXN0c1xuICBpZiAoZGF0YWJhc2VVcmxQcm9taXNlKSB7XG4gICAgcmV0dXJuIGRhdGFiYXNlVXJsUHJvbWlzZTtcbiAgfVxuXG4gIGRhdGFiYXNlVXJsUHJvbWlzZSA9IChhc3luYyAoKSA9PiB7XG4gICAgdHJ5IHtcbiAgICAgIC8vIFRyeSB0byBnZXQgZnJvbSBTZWNyZXRzIE1hbmFnZXIgZmlyc3RcbiAgICAgIGNvbnN0IGJhc2VVcmwgPSBhd2FpdCBzZWNyZXRzTWFuYWdlci5nZXREYXRhYmFzZVVybCgpO1xuICAgICAgcmV0dXJuIHNlY3VyaXR5Q29uZmlnLmJ1aWxkRGF0YWJhc2VVcmwoYmFzZVVybCk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGJ1aWxkIGRhdGFiYXNlIFVSTCcsIHsgZXJyb3IgfSk7XG4gICAgICB0aHJvdyBlcnJvcjtcbiAgICB9XG4gIH0pKCk7XG5cbiAgcmV0dXJuIGRhdGFiYXNlVXJsUHJvbWlzZTtcbn1cblxuLyoqXG4gKiBJbml0aWFsaXplIGFuZCByZXR1cm4gUHJpc21hIENsaWVudFxuICogVXNlcyBzaW5nbGV0b24gcGF0dGVybiB0byByZXVzZSBjb25uZWN0aW9uIGFjcm9zcyBMYW1iZGEgaW52b2NhdGlvbnNcbiAqIEluY2x1ZGVzIFNTTC9UTFMgY29uZmlndXJhdGlvbiBhbmQgZW5oYW5jZWQgbG9nZ2luZ1xuICovXG5hc3luYyBmdW5jdGlvbiBnZXRQcmlzbWFDbGllbnQoKTogUHJvbWlzZTxQcmlzbWFDbGllbnQ+IHtcbiAgaWYgKCFnbG9iYWwucHJpc21hKSB7XG4gICAgY29uc3QgZGF0YWJhc2VVcmwgPSBhd2FpdCBidWlsZERhdGFiYXNlVXJsKCk7XG5cbiAgICBnbG9iYWwucHJpc21hID0gbmV3IFByaXNtYUNsaWVudCh7XG4gICAgICBkYXRhc291cmNlczoge1xuICAgICAgICBkYjoge1xuICAgICAgICAgIHVybDogZGF0YWJhc2VVcmwsXG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgICAgbG9nOlxuICAgICAgICBwcm9jZXNzLmVudi5OT0RFX0VOViA9PT0gJ3Byb2R1Y3Rpb24nXG4gICAgICAgICAgPyBbJ2Vycm9yJywgJ3dhcm4nXVxuICAgICAgICAgIDogWydxdWVyeScsICdlcnJvcicsICd3YXJuJywgJ2luZm8nXSxcbiAgICAgIGVycm9yRm9ybWF0OiAncHJldHR5JyxcbiAgICB9KTtcblxuICAgIC8vIFNldHVwIGV2ZW50IGxpc3RlbmVycyBmb3IgbW9uaXRvcmluZ1xuICAgIHNldHVwUHJpc21hRXZlbnRMaXN0ZW5lcnMoZ2xvYmFsLnByaXNtYSk7XG5cbiAgICAvLyBMb2cgc2VjdXJpdHkgY29uZmlndXJhdGlvblxuICAgIHNlY3VyaXR5Q29uZmlnLmxvZ1NlY3VyaXR5Q29uZmlndXJhdGlvbigpO1xuICB9XG5cbiAgcHJpc21hID0gZ2xvYmFsLnByaXNtYTtcbiAgcmV0dXJuIHByaXNtYTtcbn1cblxuLyoqXG4gKiBTZXR1cCBQcmlzbWEgZXZlbnQgbGlzdGVuZXJzIGZvciBjb21wcmVoZW5zaXZlIGxvZ2dpbmdcbiAqL1xuZnVuY3Rpb24gc2V0dXBQcmlzbWFFdmVudExpc3RlbmVycyhjbGllbnQ6IFByaXNtYUNsaWVudCk6IHZvaWQge1xuICAvLyBMb2cgcXVlcmllcyBpbiBkZWJ1ZyBtb2RlXG4gIChjbGllbnQgYXMgYW55KS4kb24oJ3F1ZXJ5JywgKGU6IGFueSkgPT4ge1xuICAgIGlmIChwcm9jZXNzLmVudi5MT0dfTEVWRUwgPT09ICdkZWJ1ZycpIHtcbiAgICAgIGRiT3BMb2dnZXIubG9nUXVlcnlNZXRyaWNzKFxuICAgICAgICBlLnF1ZXJ5LFxuICAgICAgICBlLmR1cmF0aW9uLFxuICAgICAgICB1bmRlZmluZWQsXG4gICAgICAgIHtcbiAgICAgICAgICBvcGVyYXRpb246ICdwcmlzbWFfcXVlcnknLFxuICAgICAgICAgIHRpbWVzdGFtcDogZS50aW1lc3RhbXAudG9JU09TdHJpbmcoKSxcbiAgICAgICAgfVxuICAgICAgKTtcbiAgICB9XG4gIH0pO1xuXG4gIC8vIExvZyBlcnJvcnNcbiAgKGNsaWVudCBhcyBhbnkpLiRvbignZXJyb3InLCAoZTogYW55KSA9PiB7XG4gICAgY29uc3QgZXJyb3JDb2RlID0gKGUgYXMgYW55KS5jb2RlO1xuXG4gICAgLy8gTG9nIFNTTC9UTFMgc3BlY2lmaWMgZXJyb3JzXG4gICAgaWYgKGVycm9yQ29kZSA9PT0gJ0VDT05OUkVGVVNFRCcgfHwgZXJyb3JDb2RlID09PSAnRU5PVEZPVU5EJyB8fCBlcnJvckNvZGUgPT09ICdFQ09OTlJFU0VUJykge1xuICAgICAgZGJPcExvZ2dlci5sb2dDb25uZWN0aW9uRXJyb3IoZSBhcyBFcnJvciwge1xuICAgICAgICBzc2xFbmFibGVkOiBzZWN1cml0eUNvbmZpZy5pc1NTTEVuYWJsZWQoKSxcbiAgICAgICAgaWFtQXV0aEVuYWJsZWQ6IHNlY3VyaXR5Q29uZmlnLmlzSUFNQXV0aEVuYWJsZWQoKSxcbiAgICAgIH0pO1xuICAgIH0gZWxzZSB7XG4gICAgICBkYk9wTG9nZ2VyLmdldExvZ2dlcigpLmVycm9yKCdQcmlzbWEgZXJyb3IgZXZlbnQnLCB7XG4gICAgICAgIG1lc3NhZ2U6IGUubWVzc2FnZSxcbiAgICAgICAgY29kZTogZXJyb3JDb2RlLFxuICAgICAgICBvcGVyYXRpb246ICdwcmlzbWFfZXJyb3InLFxuICAgICAgfSk7XG4gICAgfVxuICB9KTtcblxuICAvLyBMb2cgd2FybmluZ3NcbiAgKGNsaWVudCBhcyBhbnkpLiRvbignd2FybicsIChlOiBhbnkpID0+IHtcbiAgICBkYk9wTG9nZ2VyLmdldExvZ2dlcigpLndhcm4oJ1ByaXNtYSB3YXJuaW5nJywge1xuICAgICAgbWVzc2FnZTogZS5tZXNzYWdlLFxuICAgICAgb3BlcmF0aW9uOiAncHJpc21hX3dhcm5pbmcnLFxuICAgIH0pO1xuICB9KTtcblxuICBsb2dnZXIuaW5mbygnUHJpc21hIGV2ZW50IGxpc3RlbmVycyBjb25maWd1cmVkJyk7XG59XG5cbi8qKlxuICogQ29ubmVjdCB0byBkYXRhYmFzZVxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gY29ubmVjdERhdGFiYXNlKCk6IFByb21pc2U8dm9pZD4ge1xuICB0cnkge1xuICAgIGNvbnN0IGNsaWVudCA9IGF3YWl0IGdldFByaXNtYUNsaWVudCgpO1xuICAgIGF3YWl0IGNsaWVudC4kY29ubmVjdCgpO1xuICAgIGxvZ2dlci5pbmZvKCdEYXRhYmFzZSBjb25uZWN0aW9uIGVzdGFibGlzaGVkJyk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbG9nZ2VyLmVycm9yKCdGYWlsZWQgdG8gY29ubmVjdCB0byBkYXRhYmFzZScsIHsgZXJyb3IgfSk7XG4gICAgdGhyb3cgZXJyb3I7XG4gIH1cbn1cblxuLyoqXG4gKiBEaXNjb25uZWN0IGZyb20gZGF0YWJhc2VcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGRpc2Nvbm5lY3REYXRhYmFzZSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgaWYgKHByaXNtYSkge1xuICAgIGF3YWl0IHByaXNtYS4kZGlzY29ubmVjdCgpO1xuICAgIGxvZ2dlci5pbmZvKCdEYXRhYmFzZSBjb25uZWN0aW9uIGNsb3NlZCcpO1xuICB9XG59XG5cbi8qKlxuICogR2V0IFByaXNtYSBDbGllbnQgaW5zdGFuY2VcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGdldFByaXNtYSgpOiBQcm9taXNlPFByaXNtYUNsaWVudD4ge1xuICByZXR1cm4gZ2V0UHJpc21hQ2xpZW50KCk7XG59XG5cbmV4cG9ydCBkZWZhdWx0IGdldFByaXNtYUNsaWVudDtcbiJdfQ==