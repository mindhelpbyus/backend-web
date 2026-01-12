-- First, drop the foreign key constraint that depends on TherapistProfile_pkey
ALTER TABLE "ClientProfile" DROP CONSTRAINT IF EXISTS "ClientProfile_assignedTherapistId_fkey";

-- Drop the redundant id column and make userId the primary key for TherapistProfile
ALTER TABLE "TherapistProfile" DROP CONSTRAINT "TherapistProfile_pkey";
ALTER TABLE "TherapistProfile" DROP COLUMN "id";
ALTER TABLE "TherapistProfile" ADD CONSTRAINT "TherapistProfile_pkey" PRIMARY KEY ("userId");
DROP INDEX IF EXISTS "TherapistProfile_userId_key";

-- Drop the redundant id column and make userId the primary key for ClientProfile
ALTER TABLE "ClientProfile" DROP CONSTRAINT "ClientProfile_pkey";
ALTER TABLE "ClientProfile" DROP COLUMN "id";
ALTER TABLE "ClientProfile" ADD CONSTRAINT "ClientProfile_pkey" PRIMARY KEY ("userId");
DROP INDEX IF EXISTS "ClientProfile_userId_key";

-- Re-create the foreign key reference in ClientProfile for assignedTherapist
ALTER TABLE "ClientProfile" ADD CONSTRAINT "ClientProfile_assignedTherapistId_fkey" 
  FOREIGN KEY ("assignedTherapistId") REFERENCES "TherapistProfile"("userId") ON DELETE SET NULL ON UPDATE CASCADE;
