-- Migration: replace favoriteTherapistId (single Int?) with favoriteTherapistIds (Int[] array)
-- Step 1: add new array column
ALTER TABLE "ClientProfile"
  ADD COLUMN "favoriteTherapistIds" INTEGER[] NOT NULL DEFAULT '{}';

-- Step 2: backfill — copy existing single value into the array (skip NULLs)
UPDATE "ClientProfile"
SET "favoriteTherapistIds" = ARRAY["favoriteTherapistId"]
WHERE "favoriteTherapistId" IS NOT NULL;

-- Step 3: drop old column
ALTER TABLE "ClientProfile"
  DROP COLUMN "favoriteTherapistId";
