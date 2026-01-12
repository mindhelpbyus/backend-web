/**
 * Appointments Lambda Configuration
 * Uses Prisma ORM with PostgreSQL exclusively
 */

export const getConfig = () => {
  return {
    region: process.env.AWS_REGION || process.env.REGION || 'us-east-1',
    environment: process.env.NODE_ENV || 'development',
    databaseUrl: process.env.DATABASE_URL,
  };
};
