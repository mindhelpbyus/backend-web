import { PrismaClient } from '@prisma/client';
declare global {
    var prisma: PrismaClient | undefined;
}
/**
 * Initialize and return Prisma Client
 * Uses singleton pattern to reuse connection across Lambda invocations
 * Includes SSL/TLS configuration and enhanced logging
 */
declare function getPrismaClient(): Promise<PrismaClient>;
/**
 * Connect to database
 */
export declare function connectDatabase(): Promise<void>;
/**
 * Disconnect from database
 */
export declare function disconnectDatabase(): Promise<void>;
/**
 * Get Prisma Client instance
 */
export declare function getPrisma(): Promise<PrismaClient>;
export default getPrismaClient;
