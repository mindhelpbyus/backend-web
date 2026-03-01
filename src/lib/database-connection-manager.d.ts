import { PrismaClient } from '@prisma/client';
/**
 * Manages database connections for Lambda functions
 * Handles connection pooling, lifecycle, error recovery, SSL/TLS, and IAM authentication
 */
export declare class DatabaseConnectionManager {
    private static instance;
    private prisma;
    private isConnected;
    private connectionAttempts;
    private maxRetries;
    private constructor();
    /**
     * Get singleton instance
     */
    static getInstance(): DatabaseConnectionManager;
    /**
     * Setup event handlers for connection monitoring
     */
    private setupEventHandlers;
    /**
     * Initialize database connection with retry logic
     */
    initialize(): Promise<void>;
    /**
     * Cleanup database connection
     */
    cleanup(): Promise<void>;
    /**
     * Get Prisma client instance
     */
    getClient(): PrismaClient;
    /**
     * Check if connection is active
     */
    isConnectionActive(): boolean;
    /**
     * Execute a query with automatic connection management
     */
    executeQuery<T>(queryFn: (client: PrismaClient) => Promise<T>): Promise<T>;
    /**
     * Execute a transaction
     */
    executeTransaction<T>(transactionFn: (client: PrismaClient) => Promise<T>): Promise<T>;
    /**
     * Get connection pool metrics
     */
    getMetrics(): Promise<{
        isConnected: boolean;
        connectionAttempts: number;
    }>;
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
    };
}
/**
 * Export singleton instance
 */
export declare const dbManager: DatabaseConnectionManager;
