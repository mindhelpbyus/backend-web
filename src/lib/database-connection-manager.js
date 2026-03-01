"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dbManager = exports.DatabaseConnectionManager = void 0;
const client_1 = require("@prisma/client");
const logger_1 = require("../shared/logger");
const database_operation_logger_1 = require("./database-operation-logger");
const database_security_config_1 = require("./database-security-config");
const logger = new logger_1.Logger('DatabaseConnectionManager');
const dbOpLogger = (0, database_operation_logger_1.getDatabaseOperationLogger)();
const securityConfig = (0, database_security_config_1.getDatabaseSecurityConfig)();
/**
 * Manages database connections for Lambda functions
 * Handles connection pooling, lifecycle, error recovery, SSL/TLS, and IAM authentication
 */
class DatabaseConnectionManager {
    constructor() {
        this.isConnected = false;
        this.connectionAttempts = 0;
        this.maxRetries = 3;
        this.prisma = new client_1.PrismaClient({
            log: process.env.NODE_ENV === 'production'
                ? ['error', 'warn']
                : ['query', 'error', 'warn'],
            errorFormat: 'pretty',
        });
        this.setupEventHandlers();
    }
    /**
     * Get singleton instance
     */
    static getInstance() {
        if (!DatabaseConnectionManager.instance) {
            DatabaseConnectionManager.instance = new DatabaseConnectionManager();
        }
        return DatabaseConnectionManager.instance;
    }
    /**
     * Setup event handlers for connection monitoring
     */
    setupEventHandlers() {
        this.prisma.$on('query', (e) => {
            if (process.env.LOG_LEVEL === 'debug') {
                logger.debug('Query executed', {
                    query: e.query.substring(0, 100),
                    duration: e.duration,
                });
            }
        });
        this.prisma.$on('error', (e) => {
            const errorCode = e.code;
            // Log SSL/TLS specific errors
            if (errorCode === 'ECONNREFUSED' || errorCode === 'ENOTFOUND' || errorCode === 'ECONNRESET') {
                dbOpLogger.logConnectionError(e, {
                    sslEnabled: securityConfig.isSSLEnabled(),
                    iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
                });
            }
            else {
                logger.error('Prisma error event', {
                    message: e.message,
                    code: errorCode,
                });
            }
        });
        this.prisma.$on('warn', (e) => {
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
    async initialize() {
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
                    dbOpLogger.logSSLConnection(securityConfig.getSSLConfig().mode, 'TLS 1.2+', {
                        iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
                    });
                }
                return;
            }
            catch (error) {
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
                        dbOpLogger.logAuthenticationError('Failed to authenticate with IAM credentials', {
                            attempts: this.connectionAttempts,
                        });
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
    async cleanup() {
        if (this.isConnected && this.prisma) {
            try {
                await this.prisma.$disconnect();
                this.isConnected = false;
                logger.info('Database connection closed');
            }
            catch (error) {
                logger.error('Error closing database connection', {
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        }
    }
    /**
     * Get Prisma client instance
     */
    getClient() {
        if (!this.isConnected) {
            throw new Error('Database connection not initialized. Call initialize() first.');
        }
        return this.prisma;
    }
    /**
     * Check if connection is active
     */
    isConnectionActive() {
        return this.isConnected;
    }
    /**
     * Execute a query with automatic connection management
     */
    async executeQuery(queryFn) {
        try {
            if (!this.isConnected) {
                await this.initialize();
            }
            return await queryFn(this.prisma);
        }
        catch (error) {
            logger.error('Query execution failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Execute a transaction
     */
    async executeTransaction(transactionFn) {
        try {
            if (!this.isConnected) {
                await this.initialize();
            }
            return await this.prisma.$transaction(async (tx) => {
                return await transactionFn(tx);
            });
        }
        catch (error) {
            logger.error('Transaction execution failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }
    }
    /**
     * Get connection pool metrics
     */
    async getMetrics() {
        return {
            isConnected: this.isConnected,
            connectionAttempts: this.connectionAttempts,
        };
    }
    /**
     * Get security configuration details
     */
    getSecurityConfig() {
        return {
            sslEnabled: securityConfig.isSSLEnabled(),
            sslConfig: securityConfig.getSSLConfig(),
            iamAuthEnabled: securityConfig.isIAMAuthEnabled(),
        };
    }
}
exports.DatabaseConnectionManager = DatabaseConnectionManager;
/**
 * Export singleton instance
 */
exports.dbManager = DatabaseConnectionManager.getInstance();
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZGF0YWJhc2UtY29ubmVjdGlvbi1tYW5hZ2VyLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZGF0YWJhc2UtY29ubmVjdGlvbi1tYW5hZ2VyLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQUFBLDJDQUE4QztBQUM5Qyw2Q0FBMEM7QUFDMUMsMkVBQXlFO0FBQ3pFLHlFQUF1RTtBQUV2RSxNQUFNLE1BQU0sR0FBRyxJQUFJLGVBQU0sQ0FBQywyQkFBMkIsQ0FBQyxDQUFDO0FBQ3ZELE1BQU0sVUFBVSxHQUFHLElBQUEsc0RBQTBCLEdBQUUsQ0FBQztBQUNoRCxNQUFNLGNBQWMsR0FBRyxJQUFBLG9EQUF5QixHQUFFLENBQUM7QUFFbkQ7OztHQUdHO0FBQ0gsTUFBYSx5QkFBeUI7SUFPcEM7UUFKUSxnQkFBVyxHQUFZLEtBQUssQ0FBQztRQUM3Qix1QkFBa0IsR0FBVyxDQUFDLENBQUM7UUFDL0IsZUFBVSxHQUFXLENBQUMsQ0FBQztRQUc3QixJQUFJLENBQUMsTUFBTSxHQUFHLElBQUkscUJBQVksQ0FBQztZQUM3QixHQUFHLEVBQ0QsT0FBTyxDQUFDLEdBQUcsQ0FBQyxRQUFRLEtBQUssWUFBWTtnQkFDbkMsQ0FBQyxDQUFDLENBQUMsT0FBTyxFQUFFLE1BQU0sQ0FBQztnQkFDbkIsQ0FBQyxDQUFDLENBQUMsT0FBTyxFQUFFLE9BQU8sRUFBRSxNQUFNLENBQUM7WUFDaEMsV0FBVyxFQUFFLFFBQVE7U0FDdEIsQ0FBQyxDQUFDO1FBRUgsSUFBSSxDQUFDLGtCQUFrQixFQUFFLENBQUM7SUFDNUIsQ0FBQztJQUVEOztPQUVHO0lBQ0gsTUFBTSxDQUFDLFdBQVc7UUFDaEIsSUFBSSxDQUFDLHlCQUF5QixDQUFDLFFBQVEsRUFBRSxDQUFDO1lBQ3hDLHlCQUF5QixDQUFDLFFBQVEsR0FBRyxJQUFJLHlCQUF5QixFQUFFLENBQUM7UUFDdkUsQ0FBQztRQUNELE9BQU8seUJBQXlCLENBQUMsUUFBUSxDQUFDO0lBQzVDLENBQUM7SUFFRDs7T0FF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U0FBUyxFQUFFLGNBQWMsQ0FBQyxZQUFZLEVBQUU7WUFDeEMsY0FBYyxFQUFFLGNBQWMsQ0FBQyxnQkFBZ0IsRUFBRTtTQUNsRCxDQUFDO0lBQ0osQ0FBQztDQUNGO0FBdFBELDhEQXNQQztBQUVEOztHQUVHO0FBQ1UsUUFBQSxTQUFTLEdBQUcseUJBQXlCLENBQUMsV0FBVyxFQUFFLENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBQcmlzbWFDbGllbnQgfSBmcm9tICdAcHJpc21hL2NsaWVudCc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9zaGFyZWQvbG9nZ2VyJztcbmltcG9ydCB7IGdldERhdGFiYXNlT3BlcmF0aW9uTG9nZ2VyIH0gZnJvbSAnLi9kYXRhYmFzZS1vcGVyYXRpb24tbG9nZ2VyJztcbmltcG9ydCB7IGdldERhdGFiYXNlU2VjdXJpdHlDb25maWcgfSBmcm9tICcuL2RhdGFiYXNlLXNlY3VyaXR5LWNvbmZpZyc7XG5cbmNvbnN0IGxvZ2dlciA9IG5ldyBMb2dnZXIoJ0RhdGFiYXNlQ29ubmVjdGlvbk1hbmFnZXInKTtcbmNvbnN0IGRiT3BMb2dnZXIgPSBnZXREYXRhYmFzZU9wZXJhdGlvbkxvZ2dlcigpO1xuY29uc3Qgc2VjdXJpdHlDb25maWcgPSBnZXREYXRhYmFzZVNlY3VyaXR5Q29uZmlnKCk7XG5cbi8qKlxuICogTWFuYWdlcyBkYXRhYmFzZSBjb25uZWN0aW9ucyBmb3IgTGFtYmRhIGZ1bmN0aW9uc1xuICogSGFuZGxlcyBjb25uZWN0aW9uIHBvb2xpbmcsIGxpZmVjeWNsZSwgZXJyb3IgcmVjb3ZlcnksIFNTTC9UTFMsIGFuZCBJQU0gYXV0aGVudGljYXRpb25cbiAqL1xuZXhwb3J0IGNsYXNzIERhdGFiYXNlQ29ubmVjdGlvbk1hbmFnZXIge1xuICBwcml2YXRlIHN0YXRpYyBpbnN0YW5jZTogRGF0YWJhc2VDb25uZWN0aW9uTWFuYWdlcjtcbiAgcHJpdmF0ZSBwcmlzbWE6IFByaXNtYUNsaWVudDtcbiAgcHJpdmF0ZSBpc0Nvbm5lY3RlZDogYm9vbGVhbiA9IGZhbHNlO1xuICBwcml2YXRlIGNvbm5lY3Rpb25BdHRlbXB0czogbnVtYmVyID0gMDtcbiAgcHJpdmF0ZSBtYXhSZXRyaWVzOiBudW1iZXIgPSAzO1xuXG4gIHByaXZhdGUgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5wcmlzbWEgPSBuZXcgUHJpc21hQ2xpZW50KHtcbiAgICAgIGxvZzpcbiAgICAgICAgcHJvY2Vzcy5lbnYuTk9ERV9FTlYgPT09ICdwcm9kdWN0aW9uJ1xuICAgICAgICAgID8gWydlcnJvcicsICd3YXJuJ11cbiAgICAgICAgICA6IFsncXVlcnknLCAnZXJyb3InLCAnd2FybiddLFxuICAgICAgZXJyb3JGb3JtYXQ6ICdwcmV0dHknLFxuICAgIH0pO1xuXG4gICAgdGhpcy5zZXR1cEV2ZW50SGFuZGxlcnMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgc2luZ2xldG9uIGluc3RhbmNlXG4gICAqL1xuICBzdGF0aWMgZ2V0SW5zdGFuY2UoKTogRGF0YWJhc2VDb25uZWN0aW9uTWFuYWdlciB7XG4gICAgaWYgKCFEYXRhYmFzZUNvbm5lY3Rpb25NYW5hZ2VyLmluc3RhbmNlKSB7XG4gICAgICBEYXRhYmFzZUNvbm5lY3Rpb25NYW5hZ2VyLmluc3RhbmNlID0gbmV3IERhdGFiYXNlQ29ubmVjdGlvbk1hbmFnZXIoKTtcbiAgICB9XG4gICAgcmV0dXJuIERhdGFiYXNlQ29ubmVjdGlvbk1hbmFnZXIuaW5zdGFuY2U7XG4gIH1cblxuICAvKipcbiAgICogU2V0dXAgZXZlbnQgaGFuZGxlcnMgZm9yIGNvbm5lY3Rpb24gbW9uaXRvcmluZ1xuICAgKi9cbiAgcHJpdmF0ZSBzZXR1cEV2ZW50SGFuZGxlcnMoKTogdm9pZCB7XG4gICAgKHRoaXMucHJpc21hIGFzIGFueSkuJG9uKCdxdWVyeScsIChlOiBhbnkpID0+IHtcbiAgICAgIGlmIChwcm9jZXNzLmVudi5MT0dfTEVWRUwgPT09ICdkZWJ1ZycpIHtcbiAgICAgICAgbG9nZ2VyLmRlYnVnKCdRdWVyeSBleGVjdXRlZCcsIHtcbiAgICAgICAgICBxdWVyeTogZS5xdWVyeS5zdWJzdHJpbmcoMCwgMTAwKSxcbiAgICAgICAgICBkdXJhdGlvbjogZS5kdXJhdGlvbixcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAodGhpcy5wcmlzbWEgYXMgYW55KS4kb24oJ2Vycm9yJywgKGU6IGFueSkgPT4ge1xuICAgICAgY29uc3QgZXJyb3JDb2RlID0gKGUgYXMgYW55KS5jb2RlO1xuICAgICAgXG4gICAgICAvLyBMb2cgU1NML1RMUyBzcGVjaWZpYyBlcnJvcnNcbiAgICAgIGlmIChlcnJvckNvZGUgPT09ICdFQ09OTlJFRlVTRUQnIHx8IGVycm9yQ29kZSA9PT0gJ0VOT1RGT1VORCcgfHwgZXJyb3JDb2RlID09PSAnRUNPTk5SRVNFVCcpIHtcbiAgICAgICAgZGJPcExvZ2dlci5sb2dDb25uZWN0aW9uRXJyb3IoZSBhcyBFcnJvciwge1xuICAgICAgICAgIHNzbEVuYWJsZWQ6IHNlY3VyaXR5Q29uZmlnLmlzU1NMRW5hYmxlZCgpLFxuICAgICAgICAgIGlhbUF1dGhFbmFibGVkOiBzZWN1cml0eUNvbmZpZy5pc0lBTUF1dGhFbmFibGVkKCksXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgbG9nZ2VyLmVycm9yKCdQcmlzbWEgZXJyb3IgZXZlbnQnLCB7XG4gICAgICAgICAgbWVzc2FnZTogZS5tZXNzYWdlLFxuICAgICAgICAgIGNvZGU6IGVycm9yQ29kZSxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAodGhpcy5wcmlzbWEgYXMgYW55KS4kb24oJ3dhcm4nLCAoZTogYW55KSA9PiB7XG4gICAgICBsb2dnZXIud2FybignUHJpc21hIHdhcm5pbmcnLCB7XG4gICAgICAgIG1lc3NhZ2U6IGUubWVzc2FnZSxcbiAgICAgIH0pO1xuICAgIH0pO1xuXG4gICAgLy8gTG9nIFNTTC9UTFMgY29ubmVjdGlvbiBpbmZvIG9uIHN1Y2Nlc3NmdWwgY29ubmVjdGlvblxuICAgIGlmIChzZWN1cml0eUNvbmZpZy5pc1NTTEVuYWJsZWQoKSkge1xuICAgICAgbG9nZ2VyLmluZm8oJ1NTTC9UTFMgZW5jcnlwdGlvbiBlbmFibGVkIGZvciBkYXRhYmFzZSBjb25uZWN0aW9ucycsIHtcbiAgICAgICAgc3NsQ29uZmlnOiBzZWN1cml0eUNvbmZpZy5nZXRTU0xDb25maWcoKSxcbiAgICAgICAgaWFtQXV0aEVuYWJsZWQ6IHNlY3VyaXR5Q29uZmlnLmlzSUFNQXV0aEVuYWJsZWQoKSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBJbml0aWFsaXplIGRhdGFiYXNlIGNvbm5lY3Rpb24gd2l0aCByZXRyeSBsb2dpY1xuICAgKi9cbiAgYXN5bmMgaW5pdGlhbGl6ZSgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5pc0Nvbm5lY3RlZCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHdoaWxlICh0aGlzLmNvbm5lY3Rpb25BdHRlbXB0cyA8IHRoaXMubWF4UmV0cmllcykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgdGhpcy5wcmlzbWEuJGNvbm5lY3QoKTtcbiAgICAgICAgdGhpcy5pc0Nvbm5lY3RlZCA9IHRydWU7XG4gICAgICAgIHRoaXMuY29ubmVjdGlvbkF0dGVtcHRzID0gMDtcblxuICAgICAgICAvLyBMb2cgc3VjY2Vzc2Z1bCBjb25uZWN0aW9uIHdpdGggc2VjdXJpdHkgZGV0YWlsc1xuICAgICAgICBsb2dnZXIuaW5mbygnRGF0YWJhc2UgY29ubmVjdGlvbiBlc3RhYmxpc2hlZCBzdWNjZXNzZnVsbHknLCB7XG4gICAgICAgICAgc2VjdXJpdHlDb25maWc6IHNlY3VyaXR5Q29uZmlnLmdldFNlY3VyaXR5U3VtbWFyeSgpLFxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBMb2cgU1NML1RMUyBjb25uZWN0aW9uIGRldGFpbHNcbiAgICAgICAgaWYgKHNlY3VyaXR5Q29uZmlnLmlzU1NMRW5hYmxlZCgpKSB7XG4gICAgICAgICAgZGJPcExvZ2dlci5sb2dTU0xDb25uZWN0aW9uKFxuICAgICAgICAgICAgc2VjdXJpdHlDb25maWcuZ2V0U1NMQ29uZmlnKCkubW9kZSxcbiAgICAgICAgICAgICdUTFMgMS4yKycsXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgIGlhbUF1dGhFbmFibGVkOiBzZWN1cml0eUNvbmZpZy5pc0lBTUF1dGhFbmFibGVkKCksXG4gICAgICAgICAgICB9XG4gICAgICAgICAgKTtcbiAgICAgICAgfVxuXG4gICAgICAgIHJldHVybjtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIHRoaXMuY29ubmVjdGlvbkF0dGVtcHRzKys7XG4gICAgICAgIGNvbnN0IGVycm9yTWVzc2FnZSA9IGVycm9yIGluc3RhbmNlb2YgRXJyb3IgPyBlcnJvci5tZXNzYWdlIDogU3RyaW5nKGVycm9yKTtcblxuICAgICAgICBsb2dnZXIud2FybihgRGF0YWJhc2UgY29ubmVjdGlvbiBhdHRlbXB0ICR7dGhpcy5jb25uZWN0aW9uQXR0ZW1wdHN9IGZhaWxlZGAsIHtcbiAgICAgICAgICBlcnJvcjogZXJyb3JNZXNzYWdlLFxuICAgICAgICAgIHNlY3VyaXR5Q29uZmlnOiBzZWN1cml0eUNvbmZpZy5nZXRTZWN1cml0eVN1bW1hcnkoKSxcbiAgICAgICAgfSk7XG5cbiAgICAgICAgaWYgKHRoaXMuY29ubmVjdGlvbkF0dGVtcHRzID49IHRoaXMubWF4UmV0cmllcykge1xuICAgICAgICAgIGxvZ2dlci5lcnJvcignRmFpbGVkIHRvIGVzdGFibGlzaCBkYXRhYmFzZSBjb25uZWN0aW9uIGFmdGVyIHJldHJpZXMnLCB7XG4gICAgICAgICAgICBhdHRlbXB0czogdGhpcy5jb25uZWN0aW9uQXR0ZW1wdHMsXG4gICAgICAgICAgICBzZWN1cml0eUNvbmZpZzogc2VjdXJpdHlDb25maWcuZ2V0U2VjdXJpdHlTdW1tYXJ5KCksXG4gICAgICAgICAgfSk7XG5cbiAgICAgICAgICAvLyBMb2cgYXV0aGVudGljYXRpb24gZXJyb3IgaWYgSUFNIGF1dGggaXMgZW5hYmxlZFxuICAgICAgICAgIGlmIChzZWN1cml0eUNvbmZpZy5pc0lBTUF1dGhFbmFibGVkKCkpIHtcbiAgICAgICAgICAgIGRiT3BMb2dnZXIubG9nQXV0aGVudGljYXRpb25FcnJvcihcbiAgICAgICAgICAgICAgJ0ZhaWxlZCB0byBhdXRoZW50aWNhdGUgd2l0aCBJQU0gY3JlZGVudGlhbHMnLFxuICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgYXR0ZW1wdHM6IHRoaXMuY29ubmVjdGlvbkF0dGVtcHRzLFxuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICApO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIHRocm93IGVycm9yO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gRXhwb25lbnRpYWwgYmFja29mZlxuICAgICAgICBjb25zdCBkZWxheSA9IE1hdGgucG93KDIsIHRoaXMuY29ubmVjdGlvbkF0dGVtcHRzKSAqIDEwMDA7XG4gICAgICAgIGF3YWl0IG5ldyBQcm9taXNlKChyZXNvbHZlKSA9PiBzZXRUaW1lb3V0KHJlc29sdmUsIGRlbGF5KSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENsZWFudXAgZGF0YWJhc2UgY29ubmVjdGlvblxuICAgKi9cbiAgYXN5bmMgY2xlYW51cCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5pc0Nvbm5lY3RlZCAmJiB0aGlzLnByaXNtYSkge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgdGhpcy5wcmlzbWEuJGRpc2Nvbm5lY3QoKTtcbiAgICAgICAgdGhpcy5pc0Nvbm5lY3RlZCA9IGZhbHNlO1xuICAgICAgICBsb2dnZXIuaW5mbygnRGF0YWJhc2UgY29ubmVjdGlvbiBjbG9zZWQnKTtcbiAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgIGxvZ2dlci5lcnJvcignRXJyb3IgY2xvc2luZyBkYXRhYmFzZSBjb25uZWN0aW9uJywge1xuICAgICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgUHJpc21hIGNsaWVudCBpbnN0YW5jZVxuICAgKi9cbiAgZ2V0Q2xpZW50KCk6IFByaXNtYUNsaWVudCB7XG4gICAgaWYgKCF0aGlzLmlzQ29ubmVjdGVkKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0RhdGFiYXNlIGNvbm5lY3Rpb24gbm90IGluaXRpYWxpemVkLiBDYWxsIGluaXRpYWxpemUoKSBmaXJzdC4nKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMucHJpc21hO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrIGlmIGNvbm5lY3Rpb24gaXMgYWN0aXZlXG4gICAqL1xuICBpc0Nvbm5lY3Rpb25BY3RpdmUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuaXNDb25uZWN0ZWQ7XG4gIH1cblxuICAvKipcbiAgICogRXhlY3V0ZSBhIHF1ZXJ5IHdpdGggYXV0b21hdGljIGNvbm5lY3Rpb24gbWFuYWdlbWVudFxuICAgKi9cbiAgYXN5bmMgZXhlY3V0ZVF1ZXJ5PFQ+KFxuICAgIHF1ZXJ5Rm46IChjbGllbnQ6IFByaXNtYUNsaWVudCkgPT4gUHJvbWlzZTxUPlxuICApOiBQcm9taXNlPFQ+IHtcbiAgICB0cnkge1xuICAgICAgaWYgKCF0aGlzLmlzQ29ubmVjdGVkKSB7XG4gICAgICAgIGF3YWl0IHRoaXMuaW5pdGlhbGl6ZSgpO1xuICAgICAgfVxuICAgICAgcmV0dXJuIGF3YWl0IHF1ZXJ5Rm4odGhpcy5wcmlzbWEpO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1F1ZXJ5IGV4ZWN1dGlvbiBmYWlsZWQnLCB7XG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBFeGVjdXRlIGEgdHJhbnNhY3Rpb25cbiAgICovXG4gIGFzeW5jIGV4ZWN1dGVUcmFuc2FjdGlvbjxUPihcbiAgICB0cmFuc2FjdGlvbkZuOiAoY2xpZW50OiBQcmlzbWFDbGllbnQpID0+IFByb21pc2U8VD5cbiAgKTogUHJvbWlzZTxUPiB7XG4gICAgdHJ5IHtcbiAgICAgIGlmICghdGhpcy5pc0Nvbm5lY3RlZCkge1xuICAgICAgICBhd2FpdCB0aGlzLmluaXRpYWxpemUoKTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIGF3YWl0IHRoaXMucHJpc21hLiR0cmFuc2FjdGlvbihhc3luYyAodHgpID0+IHtcbiAgICAgICAgcmV0dXJuIGF3YWl0IHRyYW5zYWN0aW9uRm4odHggYXMgUHJpc21hQ2xpZW50KTtcbiAgICAgIH0pO1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBsb2dnZXIuZXJyb3IoJ1RyYW5zYWN0aW9uIGV4ZWN1dGlvbiBmYWlsZWQnLCB7XG4gICAgICAgIGVycm9yOiBlcnJvciBpbnN0YW5jZW9mIEVycm9yID8gZXJyb3IubWVzc2FnZSA6IFN0cmluZyhlcnJvciksXG4gICAgICB9KTtcbiAgICAgIHRocm93IGVycm9yO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXQgY29ubmVjdGlvbiBwb29sIG1ldHJpY3NcbiAgICovXG4gIGFzeW5jIGdldE1ldHJpY3MoKTogUHJvbWlzZTx7XG4gICAgaXNDb25uZWN0ZWQ6IGJvb2xlYW47XG4gICAgY29ubmVjdGlvbkF0dGVtcHRzOiBudW1iZXI7XG4gIH0+IHtcbiAgICByZXR1cm4ge1xuICAgICAgaXNDb25uZWN0ZWQ6IHRoaXMuaXNDb25uZWN0ZWQsXG4gICAgICBjb25uZWN0aW9uQXR0ZW1wdHM6IHRoaXMuY29ubmVjdGlvbkF0dGVtcHRzLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogR2V0IHNlY3VyaXR5IGNvbmZpZ3VyYXRpb24gZGV0YWlsc1xuICAgKi9cbiAgZ2V0U2VjdXJpdHlDb25maWcoKToge1xuICAgIHNzbEVuYWJsZWQ6IGJvb2xlYW47XG4gICAgc3NsQ29uZmlnOiB7XG4gICAgICBtb2RlOiBzdHJpbmc7XG4gICAgICBjZXJ0UGF0aD86IHN0cmluZztcbiAgICAgIGVuZm9yY2VkOiBib29sZWFuO1xuICAgIH07XG4gICAgaWFtQXV0aEVuYWJsZWQ6IGJvb2xlYW47XG4gIH0ge1xuICAgIHJldHVybiB7XG4gICAgICBzc2xFbmFibGVkOiBzZWN1cml0eUNvbmZpZy5pc1NTTEVuYWJsZWQoKSxcbiAgICAgIHNzbENvbmZpZzogc2VjdXJpdHlDb25maWcuZ2V0U1NMQ29uZmlnKCksXG4gICAgICBpYW1BdXRoRW5hYmxlZDogc2VjdXJpdHlDb25maWcuaXNJQU1BdXRoRW5hYmxlZCgpLFxuICAgIH07XG4gIH1cbn1cblxuLyoqXG4gKiBFeHBvcnQgc2luZ2xldG9uIGluc3RhbmNlXG4gKi9cbmV4cG9ydCBjb25zdCBkYk1hbmFnZXIgPSBEYXRhYmFzZUNvbm5lY3Rpb25NYW5hZ2VyLmdldEluc3RhbmNlKCk7XG4iXX0=