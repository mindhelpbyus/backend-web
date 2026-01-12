/**
 * Configuration for Therapist Extended Profile Lambda
 * Uses Prisma ORM for database operations
 */

// Prisma configuration is handled by prisma-service.ts
// No additional configuration needed for this Lambda

export const SERVICE_CONFIG = {
  name: 'therapist-extended-profile',
  version: '1.0.0',
  description: 'Lambda function for managing therapist extended profile data',
  database: 'Prisma ORM with PostgreSQL (bedrockhealth schema)',
  features: [
    'Therapist profile CRUD operations',
    'Extended profile fields (licenses, specialties, NPI)',
    'Review management',
    'Data transformation for API compatibility'
  ]
};
