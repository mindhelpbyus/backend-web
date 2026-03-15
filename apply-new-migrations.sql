-- Apply missing migrations to RDS database
-- Covers migrations from 20260307075617 onwards

-- Migration: 20260307075617_add_journal_entry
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

CREATE INDEX IF NOT EXISTS "JournalEntry_userId_idx" ON "JournalEntry"("userId");
CREATE INDEX IF NOT EXISTS "JournalEntry_createdAt_idx" ON "JournalEntry"("createdAt");
CREATE INDEX IF NOT EXISTS "JournalEntry_mood_idx" ON "JournalEntry"("mood");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'JournalEntry_userId_fkey'
  ) THEN
    ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Migration: 20260307223818_add_daily_mood
CREATE TABLE IF NOT EXISTS "DailyMood" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "mood" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DailyMood_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DailyMood_userId_idx" ON "DailyMood"("userId");
CREATE INDEX IF NOT EXISTS "DailyMood_createdAt_idx" ON "DailyMood"("createdAt");
CREATE INDEX IF NOT EXISTS "DailyMood_mood_idx" ON "DailyMood"("mood");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'DailyMood_userId_fkey'
  ) THEN
    ALTER TABLE "DailyMood" ADD CONSTRAINT "DailyMood_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Migration: 20260315035648_add_homework (also includes NotificationLog + NotificationTemplate)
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

CREATE INDEX IF NOT EXISTS "NotificationLog_userId_idx" ON "NotificationLog"("userId");
CREATE INDEX IF NOT EXISTS "NotificationLog_channel_idx" ON "NotificationLog"("channel");
CREATE INDEX IF NOT EXISTS "NotificationLog_status_idx" ON "NotificationLog"("status");
CREATE INDEX IF NOT EXISTS "NotificationLog_createdAt_idx" ON "NotificationLog"("createdAt");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'NotificationLog_userId_fkey'
  ) THEN
    ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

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

CREATE UNIQUE INDEX IF NOT EXISTS "NotificationTemplate_name_key" ON "NotificationTemplate"("name");
CREATE INDEX IF NOT EXISTS "NotificationTemplate_channel_idx" ON "NotificationTemplate"("channel");
CREATE INDEX IF NOT EXISTS "NotificationTemplate_isActive_idx" ON "NotificationTemplate"("isActive");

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

CREATE INDEX IF NOT EXISTS "Homework_clientId_idx" ON "Homework"("clientId");
CREATE INDEX IF NOT EXISTS "Homework_therapistId_idx" ON "Homework"("therapistId");
CREATE INDEX IF NOT EXISTS "Homework_status_idx" ON "Homework"("status");
CREATE INDEX IF NOT EXISTS "Homework_assignedDate_idx" ON "Homework"("assignedDate");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Homework_clientId_fkey'
  ) THEN
    ALTER TABLE "Homework" ADD CONSTRAINT "Homework_clientId_fkey"
      FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Homework_therapistId_fkey'
  ) THEN
    ALTER TABLE "Homework" ADD CONSTRAINT "Homework_therapistId_fkey"
      FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Homework_appointmentId_fkey'
  ) THEN
    ALTER TABLE "Homework" ADD CONSTRAINT "Homework_appointmentId_fkey"
      FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Record migrations in _prisma_migrations
INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
VALUES
    ('journal-migration', 'journal', NOW(), '20260307075617_add_journal_entry', NULL, NULL, NOW(), 1),
    ('dailymood-migration', 'dailymood', NOW(), '20260307223818_add_daily_mood', NULL, NULL, NOW(), 1),
    ('homework-migration', 'homework', NOW(), '20260315035648_add_homework', NULL, NULL, NOW(), 1)
ON CONFLICT (id) DO NOTHING;
