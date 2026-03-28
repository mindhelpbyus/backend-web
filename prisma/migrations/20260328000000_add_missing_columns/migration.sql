-- Add missing columns that were recorded in _prisma_migrations but never applied to the DB
-- Using IF NOT EXISTS to be idempotent

-- Add phone to User table (from 20260322000000_add_client_fields)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phone" TEXT;

-- Add introFee and regularFee to TherapistProfile (from 20260320120000_add_session_fees)
ALTER TABLE "TherapistProfile" ADD COLUMN IF NOT EXISTS "introFee" DOUBLE PRECISION;
ALTER TABLE "TherapistProfile" ADD COLUMN IF NOT EXISTS "regularFee" DOUBLE PRECISION;
