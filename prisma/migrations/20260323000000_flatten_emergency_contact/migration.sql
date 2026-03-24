-- Migration: flatten emergencyContact JSON into two explicit columns
-- Step 1: add new columns
ALTER TABLE "ClientProfile"
  ADD COLUMN "emergencyContactName"  TEXT,
  ADD COLUMN "emergencyContactPhone" TEXT;

-- Step 2: backfill from existing JSON
UPDATE "ClientProfile"
SET
  "emergencyContactName"  = "emergencyContact" ->> 'name',
  "emergencyContactPhone" = "emergencyContact" ->> 'phone'
WHERE "emergencyContact" IS NOT NULL;

-- Step 3: drop old column
ALTER TABLE "ClientProfile"
  DROP COLUMN "emergencyContact";
