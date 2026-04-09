-- AddColumn: Fund Account Validation fields for RazorpayX FAV
-- Phase 1 of Fund Account Validation (FAV) implementation

ALTER TABLE "TherapistProfile" ADD COLUMN "razorpayFavId" TEXT;
ALTER TABLE "TherapistProfile" ADD COLUMN "bankVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TherapistProfile" ADD COLUMN "bankRegisteredName" TEXT;
