-- AlterTable: Add phone to User
ALTER TABLE "User" ADD COLUMN "phone" TEXT;

-- AlterTable: Add sessionCategory, aiConsentGiven, actualDuration to Appointment
ALTER TABLE "Appointment" ADD COLUMN "sessionCategory" TEXT NOT NULL DEFAULT 'regular',
ADD COLUMN "aiConsentGiven" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "actualDuration" INTEGER;

-- AlterTable: Add favoriteTherapistId to ClientProfile
ALTER TABLE "ClientProfile" ADD COLUMN "favoriteTherapistId" INTEGER;

-- CreateIndex
CREATE INDEX "ClientProfile_favoriteTherapistId_idx" ON "ClientProfile"("favoriteTherapistId");
