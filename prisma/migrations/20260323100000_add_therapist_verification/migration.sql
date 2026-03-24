-- AlterTable
ALTER TABLE "TherapistProfile" ADD COLUMN "isVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TherapistProfile" ADD COLUMN "verifiedAt" TIMESTAMP(3);
