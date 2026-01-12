-- Add profilePhoto column to User table
ALTER TABLE "User" ADD COLUMN "profilePhoto" TEXT;

-- Migrate existing profilePhoto data from TherapistProfile to User
UPDATE "User" u
SET "profilePhoto" = tp."profilePhoto"
FROM "TherapistProfile" tp
WHERE u.id = tp."userId" AND tp."profilePhoto" IS NOT NULL;

-- Remove profilePhoto column from TherapistProfile
ALTER TABLE "TherapistProfile" DROP COLUMN "profilePhoto";
