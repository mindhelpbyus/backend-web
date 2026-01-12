-- Add gender column to User table
ALTER TABLE "User" ADD COLUMN "gender" TEXT;

-- Add location and rating columns to TherapistProfile table
ALTER TABLE "TherapistProfile" ADD COLUMN "location" TEXT;
ALTER TABLE "TherapistProfile" ADD COLUMN "rating" DOUBLE PRECISION;
