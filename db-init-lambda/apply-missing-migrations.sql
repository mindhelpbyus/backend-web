-- Apply missing migrations to RDS database
-- These migrations were not included in the initial database setup

-- Migration: 20260224072505_add_reviews_table
CREATE TABLE IF NOT EXISTS "Review" (
    "id" SERIAL NOT NULL,
    "therapistId" INTEGER NOT NULL,
    "clientId" INTEGER,
    "appointmentId" INTEGER,
    "reviewerName" TEXT NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "comment" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Review_therapistId_idx" ON "Review"("therapistId");
CREATE INDEX IF NOT EXISTS "Review_clientId_idx" ON "Review"("clientId");
CREATE INDEX IF NOT EXISTS "Review_rating_idx" ON "Review"("rating");

-- Add foreign keys for Review table
ALTER TABLE "Review" ADD CONSTRAINT IF NOT EXISTS "Review_therapistId_fkey" FOREIGN KEY ("therapistId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT IF NOT EXISTS "Review_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT IF NOT EXISTS "Review_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration: 20260226034733_add_cognito_id
-- Add cognitoId column to User table
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "cognitoId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_cognitoId_key" ON "User"("cognitoId");
CREATE INDEX IF NOT EXISTS "User_cognitoId_idx" ON "User"("cognitoId");

-- Migration: 20260226045346_add_payment_transaction_id
-- Add paymentTransactionId column to Appointment table
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "paymentTransactionId" TEXT;

-- Migration: 20260228053057_add_refund_transaction_id
-- Add refundTransactionId column to Appointment table
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "refundTransactionId" TEXT;

-- Create _prisma_migrations table if it doesn't exist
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

-- Insert migration records
INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
VALUES 
    ('init-migration', 'init', NOW(), '20260210072218_init', NULL, NULL, NOW(), 1),
    ('reviews-migration', 'reviews', NOW(), '20260224072505_add_reviews_table', NULL, NULL, NOW(), 1),
    ('cognito-migration', 'cognito', NOW(), '20260226034733_add_cognito_id', NULL, NULL, NOW(), 1),
    ('payment-migration', 'payment', NOW(), '20260226045346_add_payment_transaction_id', NULL, NULL, NOW(), 1),
    ('refund-migration', 'refund', NOW(), '20260228053057_add_refund_transaction_id', NULL, NULL, NOW(), 1)
ON CONFLICT (id) DO NOTHING;
