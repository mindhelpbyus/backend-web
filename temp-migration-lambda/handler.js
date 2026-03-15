const { Client } = require('pg');

exports.handler = async (event) => {
  console.log('Starting Homework & Notification migration...');
  
  // Get database connection details from environment or event
  const dbHost = process.env.DB_HOST || 'telehealth-db-dev.cyl2i04gkykn.us-east-1.rds.amazonaws.com';
  const dbPassword = process.env.DB_PASSWORD || 'n5psGEO9eqU9Ac3xGz9X5LVVP4LcGYca';
  
  const connectionString = `postgresql://postgres:${dbPassword}@${dbHost}:5432/telehealth_db?sslmode=require`;
  
  const client = new Client({ 
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database');
    
    // Create _prisma_migrations table if it doesn't exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        "id" VARCHAR(36) NOT NULL,
        "checksum" VARCHAR(64) NOT NULL,
        "finished_at" TIMESTAMP(3),
        "migration_name" VARCHAR(255) NOT NULL,
        "logs" TEXT,
        "rolled_back_at" TIMESTAMP(3),
        "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "applied_steps_count" INTEGER NOT NULL DEFAULT 0,
        CONSTRAINT "_prisma_migrations_pkey" PRIMARY KEY ("id")
      );
    `);
    
    const migrationSQL = `
-- CreateTable
CREATE TABLE IF NOT EXISTS "NotificationLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "channel" TEXT NOT NULL,
    "templateId" TEXT,
    "recipient" TEXT NOT NULL,
    "subject" TEXT,
    "status" TEXT NOT NULL,
    "externalMsgId" TEXT,
    "errorMessage" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "NotificationTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "subject" TEXT,
    "bodyHtml" TEXT,
    "bodyText" TEXT NOT NULL,
    "variables" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Homework" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "therapistId" INTEGER NOT NULL,
    "appointmentId" INTEGER,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "category" TEXT,
    "status" TEXT NOT NULL DEFAULT 'assigned',
    "assignedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3),
    "completedDate" TIMESTAMP(3),
    "clientResponse" TEXT,
    "therapistFeedback" TEXT,
    "templateId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Homework_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NotificationLog_userId_idx" ON "NotificationLog"("userId");
CREATE INDEX IF NOT EXISTS "NotificationLog_channel_idx" ON "NotificationLog"("channel");
CREATE INDEX IF NOT EXISTS "NotificationLog_status_idx" ON "NotificationLog"("status");
CREATE INDEX IF NOT EXISTS "NotificationLog_createdAt_idx" ON "NotificationLog"("createdAt");

-- CreateIndex
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relname = 'NotificationTemplate_name_key') THEN
        CREATE UNIQUE INDEX "NotificationTemplate_name_key" ON "NotificationTemplate"("name");
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS "NotificationTemplate_channel_idx" ON "NotificationTemplate"("channel");
CREATE INDEX IF NOT EXISTS "NotificationTemplate_isActive_idx" ON "NotificationTemplate"("isActive");

CREATE INDEX IF NOT EXISTS "Homework_clientId_idx" ON "Homework"("clientId");
CREATE INDEX IF NOT EXISTS "Homework_therapistId_idx" ON "Homework"("therapistId");
CREATE INDEX IF NOT EXISTS "Homework_status_idx" ON "Homework"("status");
CREATE INDEX IF NOT EXISTS "Homework_assignedDate_idx" ON "Homework"("assignedDate");

-- AddForeignKey
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'NotificationLog_userId_fkey'
    ) THEN
        ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Homework_clientId_fkey'
    ) THEN
        ALTER TABLE "Homework" ADD CONSTRAINT "Homework_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Homework_therapistId_fkey'
    ) THEN
        ALTER TABLE "Homework" ADD CONSTRAINT "Homework_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Homework_appointmentId_fkey'
    ) THEN
        ALTER TABLE "Homework" ADD CONSTRAINT "Homework_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
    `;
    
    console.log('Running SQL...');
    await client.query(migrationSQL);
    
    // Record migration
    console.log('Recording migration in Prisma...');
    await client.query(`
      INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
      VALUES ('homework-migration-run', 'homework', NOW(), '20260315035648_add_homework', NULL, NULL, NOW(), 1)
      ON CONFLICT (id) DO NOTHING;
    `);
    
    console.log('Migration completed successfully');
    
    return {
      statusCode: 200,
      body: JSON.stringify({ 
        success: true,
        message: 'Homework and Notification migration completed successfully' 
      })
    };
    
  } catch (error) {
    console.error('Migration error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({ 
        success: false,
        error: error.message 
      })
    };
  } finally {
    await client.end();
  }
};
