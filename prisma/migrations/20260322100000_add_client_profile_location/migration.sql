-- AlterTable
ALTER TABLE "ClientProfile" ADD COLUMN "location" TEXT;
ALTER TABLE "ClientProfile" ADD COLUMN "preferredLanguages" TEXT[] DEFAULT ARRAY[]::TEXT[];
