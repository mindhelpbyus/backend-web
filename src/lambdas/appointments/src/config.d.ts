/**
 * Appointments Lambda Configuration
 * Uses Prisma ORM with PostgreSQL exclusively
 */
export declare const getConfig: () => {
    region: string;
    environment: string;
    databaseUrl: string | undefined;
};
