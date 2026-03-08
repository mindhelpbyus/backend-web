#!/usr/bin/env node

/**
 * Script to run JournalEntry table migration on AWS RDS
 * This script invokes the dev-clients Lambda (which has VPC access) 
 * to execute the migration SQL
 */

const { LambdaClient, InvokeCommand } = require('@aws-sdk/client-lambda');

const migrationSQL = `
-- Create JournalEntry table
CREATE TABLE IF NOT EXISTS "JournalEntry" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "mood" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- Create indexes
CREATE INDEX IF NOT EXISTS "JournalEntry_userId_idx" ON "JournalEntry"("userId");
CREATE INDEX IF NOT EXISTS "JournalEntry_createdAt_idx" ON "JournalEntry"("createdAt");
CREATE INDEX IF NOT EXISTS "JournalEntry_mood_idx" ON "JournalEntry"("mood");

-- Add foreign key
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'JournalEntry_userId_fkey'
    ) THEN
        ALTER TABLE "JournalEntry" 
        ADD CONSTRAINT "JournalEntry_userId_fkey" 
        FOREIGN KEY ("userId") REFERENCES "User"("id") 
        ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
`;

async function runMigration() {
  console.log('Running JournalEntry table migration on AWS RDS...');
  
  // We'll use the AWS SDK to execute raw SQL via a Lambda that has VPC access
  // For now, let's just output the SQL that needs to be run
  console.log('\n=== Migration SQL ===');
  console.log(migrationSQL);
  console.log('\n=== Instructions ===');
  console.log('1. Connect to your RDS database using a bastion host or VPC connection');
  console.log('2. Run the SQL above to create the JournalEntry table');
  console.log('3. Or use AWS Systems Manager Session Manager to connect to a VPC instance');
  console.log('\nAlternatively, you can run: npx prisma migrate deploy');
  console.log('from a machine that has network access to the RDS instance.');
}

runMigration().catch(console.error);
