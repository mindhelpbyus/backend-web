-- DropIndex
DROP INDEX "ClientProfile_userId_idx";

-- DropIndex
DROP INDEX "TherapistProfile_userId_idx";

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "consultingReason" TEXT,
ADD COLUMN     "gst" DOUBLE PRECISION,
ADD COLUMN     "serviceCharge" DOUBLE PRECISION,
ADD COLUMN     "sessionFees" DOUBLE PRECISION,
ADD COLUMN     "totalFees" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "TherapistProfile" ADD COLUMN     "sessionFees" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "dateOfBirth" TIMESTAMP(3);
