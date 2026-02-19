/**
 * Prisma Service Layer
 * Provides singleton instance of Prisma Client for all Lambda functions
 * Handles connection pooling and lifecycle management
 * Integrates logging and CloudWatch metrics
 */
import { PrismaClient } from '@prisma/client';
/**
 * Get or create Prisma Client instance
 * Uses singleton pattern to reuse connections across Lambda invocations
 * Integrates logging and metrics collection
 */
export declare function getPrisma(): PrismaClient;
/**
 * Disconnect Prisma Client
 * Call this during Lambda shutdown or in tests
 */
export declare function disconnectPrisma(): Promise<void>;
/**
 * Health check for database connection
 */
export declare function checkDatabaseHealth(): Promise<boolean>;
/**
 * Execute a transaction with logging and metrics
 * Useful for operations that need to be atomic
 */
export declare function executeTransaction<T>(callback: (prisma: PrismaClient) => Promise<T>, transactionName?: string): Promise<T>;
//# sourceMappingURL=prisma-service.d.ts.map